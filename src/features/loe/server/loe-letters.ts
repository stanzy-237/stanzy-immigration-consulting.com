import { randomUUID } from 'node:crypto';

import { TRPCError } from '@trpc/server';
import { metric } from '@vercel/functions';

import { bodyFromText, type DocumentBody, documentBodySchema, plainText } from '@/features/ai/lib/document-body';
import { recordCost, requireConsent } from '@/features/ai/server/ai-runs';
import { openJson, sealJson } from '@/features/ai/server/sealed-text';
import { CreditError, refund, spend } from '@/features/credits/server/ledger';
import { type DraftLetterInput, LOE_ERRORS, LOE_RUNNING_MAX, type LoeLanguage, type LoeRequest, loeAction, parseNotes, parseRequest } from '@/features/loe/lib/loe-letter';
import type { LetterCase, LetterFile, WriteInput, WrittenLetter } from '@/features/loe/server/loe-write';
import type { TRPCContext } from '@/server/trpc/context';

type Db = TRPCContext['prisma'];

/** A letter being written, as the workflow carries it: ids only, never the Client's words. */
export type LoeDraftJob = { runId: string; accountId: string; importIds: string[] };
type StartJob = (job: LoeDraftJob) => Promise<unknown>;

/** The Account's own letter, or NOT_FOUND. The owner is always the session's, never input. */
export async function ownLetter(db: Db, accountId: string, letterId: string) {
  const letter = await db.loeLetter.findFirst({ where: { id: letterId, accountId } });
  if (!letter) throw new TRPCError({ code: 'NOT_FOUND' });
  return letter;
}

/**
 * « Rédiger · X cr »: checks the imports are the Account's own, spends the
 * letter's cost (LOE_DOCUMENTS with files, LOE_TEXT without) so « pas assez
 * de crédits » is immediate, keeps the request sealed, and writes the letter
 * in the background (`runDraft`). A failure later gives the credits back.
 */
export async function startDraft(db: Db, accountId: string, input: DraftLetterInput, startJob: StartJob): Promise<{ letterId: string }> {
  await requireConsent(db, accountId);
  const importIds = [...new Set(input.importIds)];
  const imports = importIds.length ? await db.aiImport.findMany({ where: { id: { in: importIds }, accountId }, select: { id: true, fileName: true } }) : [];
  if (imports.length !== importIds.length) throw new TRPCError({ code: 'NOT_FOUND' });
  const running = await db.loeLetter.count({ where: { accountId, status: 'RUNNING' } });
  if (running >= LOE_RUNNING_MAX) throw new TRPCError({ code: 'CONFLICT', message: LOE_ERRORS.running });

  const action = loeAction(importIds.length);
  const runId = randomUUID();
  const job: LoeDraftJob = { runId, accountId, importIds };
  await db.aiRun.create({ data: { id: runId, accountId, action } });
  try {
    const spent = await spend(db, { accountId, action, run: runId });
    await db.aiRun.update({ where: { id: runId }, data: { credits: spent.credits } });
  } catch (error) {
    const reason = error instanceof CreditError ? error.reason : 'spend_failed';
    await db.aiRun.updateMany({ where: { id: runId, status: 'RUNNING' }, data: { status: 'FAILED', failureCode: reason, finishedAt: new Date() } });
    await refund(db, runId);
    if (error instanceof CreditError) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: error.reason });
    throw error;
  }

  try {
    const request: LoeRequest = { text: input.text, files: imports.map((file) => file.fileName) };
    const letter = await db.loeLetter.create({ data: { accountId, runId, action, language: input.language, request: await sealJson(request) }, select: { id: true } });
    await startJob(job);
    return { letterId: letter.id };
  } catch (error) {
    console.error('[loe] could not start a letter', runId, error);
    await failDraft(job, db);
    throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
  }
}

type Write = (input: WriteInput) => Promise<WrittenLetter>;
type OpenImport = (row: { objectKey: string; wrappedKey: string; iv: string; fileName: string; contentType: string }) => Promise<ArrayBuffer>;

/** The letter as the editor opens it: « Objet : … » in bold, then its paragraphs. */
export function letterBody(letter: Pick<WrittenLetter, 'subject' | 'paragraphs'>, language: LoeLanguage): DocumentBody {
  const subject = `${language === 'en' ? 'Subject:' : 'Objet :'} ${letter.subject}`;
  const body = bodyFromText([subject, ...letter.paragraphs].join('\n\n'));
  const first = body.doc.content[0];
  if (first?.type === 'paragraph') first.content = first.content?.map((node) => (node.type === 'text' ? { ...node, marks: [{ type: 'bold' as const }] } : node));
  return documentBodySchema.parse(body);
}

const DEFAULT_TITLE: Record<LoeLanguage, string> = { fr: 'Lettre explicative', en: 'Letter of explanation' };

/**
 * The letter itself, in the workflow's one step: reads the request and the
 * documents, writes, saves the document and the notes, closes the run.
 * Nothing the Client wrote leaves this step. Safe to run twice.
 */
export async function runDraft(job: LoeDraftJob, deps: { db: Db; write: Write; open: OpenImport }): Promise<void> {
  const { db } = deps;
  const letter = await db.loeLetter.findUnique({ where: { runId: job.runId } });
  if (!letter || letter.status !== 'RUNNING' || letter.accountId !== job.accountId) return;
  const request = await openJson(letter.request, parseRequest);
  if (!request) throw new Error('request_unreadable');
  const language = letter.language === 'en' ? 'en' : 'fr';
  const cases: LetterCase[] = await db.loeCase.findMany({ where: { active: true }, orderBy: { position: 'asc' }, select: { key: true, titleEn: true, guide: true } });
  const rows = job.importIds.length
    ? await db.aiImport.findMany({
        where: { id: { in: job.importIds }, accountId: job.accountId },
        select: { objectKey: true, wrappedKey: true, iv: true, fileName: true, contentType: true },
      })
    : [];
  const files: LetterFile[] = await Promise.all(rows.map(async (row) => ({ fileName: row.fileName, bytes: new Uint8Array(await deps.open(row)) })));

  const written = await deps.write({ language, text: request.text, files, cases });
  const body = letterBody(written, language);
  const title = written.subject.slice(0, 120) || DEFAULT_TITLE[language];
  const notes = await sealJson(written.notes);

  const saved = await db.$transaction(async (tx) => {
    const current = await tx.loeLetter.findUnique({ where: { id: letter.id }, select: { status: true } });
    if (current?.status !== 'RUNNING') return false;
    const doc = await tx.aiDocument.create({ data: { accountId: job.accountId, action: letter.action, title, content: plainText(body.doc), body }, select: { id: true } });
    await tx.loeLetter.update({ where: { id: letter.id }, data: { status: 'SUCCEEDED', caseKey: written.caseKey, notes, documentId: doc.id } });
    await tx.aiRun.update({
      where: { id: job.runId },
      data: { status: 'SUCCEEDED', documentId: doc.id, latencyMs: written.latencyMs, inputTokens: written.inputTokens, outputTokens: written.outputTokens, finishedAt: new Date() },
    });
    return true;
  });
  if (!saved) return;
  metric('ai.run', 1, { action: letter.action, outcome: 'success' });
  metric('ai.latency_ms', written.latencyMs, { action: letter.action });
  await recordCost(db, { runId: job.runId, action: letter.action }, written.generationId);
}

/** A letter that was not written: closed, and its credits given back (`refund:<runId>`). Safe twice. */
export async function failDraft(job: LoeDraftJob, db?: Db): Promise<void> {
  const prisma = db ?? (await import('@/server/db/client')).prisma;
  const { count } = await prisma.loeLetter.updateMany({ where: { runId: job.runId, status: 'RUNNING' }, data: { status: 'FAILED' } });
  await prisma.aiRun.updateMany({ where: { id: job.runId, status: 'RUNNING' }, data: { status: 'FAILED', failureCode: 'model_error', finishedAt: new Date() } });
  await refund(prisma, job.runId);
  if (count === 0) return;
  metric('ai.run', 1, { action: 'LOE', outcome: 'failure' });
  console.error('[loe] letter failed', job.runId);
}

/** The case titles, by key. */
async function caseTitles(db: Db): Promise<Map<string, { fr: string; en: string }>> {
  const rows = await db.loeCase.findMany({ select: { key: true, titleFr: true, titleEn: true } });
  return new Map(rows.map((row) => [row.key, { fr: row.titleFr, en: row.titleEn }]));
}

/** Récents: the Account's letters, newest first. A written letter whose document was deleted is left out. */
export async function listLetters(db: Db, accountId: string) {
  const [rows, titles] = await Promise.all([
    db.loeLetter.findMany({
      where: { accountId },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: { id: true, status: true, language: true, caseKey: true, request: true, documentId: true, updatedAt: true, document: { select: { title: true } } },
    }),
    caseTitles(db),
  ]);
  const shown = rows.filter((row) => row.status !== 'SUCCEEDED' || row.documentId);
  return Promise.all(
    shown.map(async ({ request, document, caseKey, ...row }) => ({
      ...row,
      title: document?.title ?? null,
      caseTitle: caseKey ? (titles.get(caseKey) ?? null) : null,
      // What the Client wrote, to name a letter that has no title yet.
      excerpt: document ? null : ((await openJson(request, parseRequest))?.text.slice(0, 80) ?? null),
    })),
  );
}

/** One letter, opened for its owner: the request, the notes, where it opens. */
export async function letterView(db: Db, accountId: string, letterId: string) {
  const letter = await ownLetter(db, accountId, letterId);
  const [request, notes, run, titles] = await Promise.all([
    openJson(letter.request, parseRequest),
    openJson(letter.notes, parseNotes),
    db.aiRun.findUnique({ where: { id: letter.runId }, select: { credits: true, failureCode: true } }),
    caseTitles(db),
  ]);
  return {
    id: letter.id,
    status: letter.status,
    action: letter.action,
    language: letter.language,
    request: request ?? { text: '', files: [] },
    notes: notes ?? [],
    caseTitle: letter.caseKey ? (titles.get(letter.caseKey) ?? null) : null,
    documentId: letter.documentId,
    credits: run?.credits ?? 0,
    failureCode: run?.failureCode ?? null,
    createdAt: letter.createdAt,
  };
}

/** Deletes a letter and its document. Not while it is being written. */
export async function deleteLetter(db: Db, accountId: string, letterId: string): Promise<{ letterId: string }> {
  const letter = await ownLetter(db, accountId, letterId);
  if (letter.status === 'RUNNING') throw new TRPCError({ code: 'CONFLICT', message: LOE_ERRORS.running });
  await db.$transaction(async (tx) => {
    await tx.loeLetter.deleteMany({ where: { id: letter.id, accountId } });
    if (letter.documentId) await tx.aiDocument.deleteMany({ where: { id: letter.documentId, accountId } });
  });
  return { letterId };
}

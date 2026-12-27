import { randomUUID } from 'node:crypto';

import { TRPCError } from '@trpc/server';
import { metric } from '@vercel/functions';

import { requireConsent } from '@/features/ai/server/ai-runs';
import { openJson, sealJson } from '@/features/ai/server/sealed-text';
import {
  CNP_DAILY_ROUNDS,
  CNP_ERRORS,
  CNP_FREE_ROUNDS,
  CNP_MAX_THREADS,
  CNP_ROUND_ACTION,
  type Fact,
  factsSchema,
  mergeFacts,
  missingFacts,
  type RoundBody,
  roundBodySchema,
  type ThreadOptions,
  type UserBody,
  userBodySchema,
} from '@/features/cnp/lib/cnp-thread';
import type { RoundFile } from '@/features/cnp/server/cnp-round';
import type { TRPCContext } from '@/server/trpc/context';

type Db = TRPCContext['prisma'];

/** A questions round, as the workflow carries it: ids only, never the Client's words. */
export type CnpRoundJob = { runId: string; accountId: string; threadId: string; userMessageId: string; importIds: string[] };
type StartJob = (job: CnpRoundJob) => Promise<unknown>;

const parseFacts = (value: unknown): Fact[] | null => factsSchema.safeParse(value).data ?? null;
const parseUser = (value: unknown): UserBody | null => userBodySchema.safeParse(value).data ?? null;
const parseRound = (value: unknown): RoundBody | null => roundBodySchema.safeParse(value).data ?? null;

/** The facts of a thread, opened. */
export const openFacts = async (sealed: string | null): Promise<Fact[]> => (await openJson(sealed, parseFacts)) ?? [];

/** The Account's own thread, or NOT_FOUND. The owner is always the session's, never input. */
export async function ownThread(db: Db, accountId: string, threadId: string) {
  const thread = await db.cnpThread.findFirst({
    where: { id: threadId, accountId },
    select: { id: true, code: true, employment: true, income: true, english: true, roundsUsed: true, facts: true, updatedAt: true },
  });
  if (!thread) throw new TRPCError({ code: 'NOT_FOUND' });
  return thread;
}

/** A code of the official list, with its title in both languages. */
export async function knownCode(db: Db, code: string) {
  const group = await db.cnpUnitGroup.findUnique({ where: { code }, select: { code: true, teer: true, titleFr: true, titleEn: true } });
  if (!group) throw new TRPCError({ code: 'BAD_REQUEST', message: CNP_ERRORS.unknownCode });
  return group;
}

export async function createThread(db: Db, accountId: string, input: { code: string; employment: ThreadOptions['employment']; income: boolean; english: boolean }) {
  await knownCode(db, input.code);
  const count = await db.cnpThread.count({ where: { accountId } });
  if (count >= CNP_MAX_THREADS) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: CNP_ERRORS.tooManyThreads });
  return db.cnpThread.create({ data: { accountId, ...input }, select: { id: true } });
}

/** The Account's jobs, newest first, named by their employer when one is known. */
export async function listThreads(db: Db, accountId: string) {
  const rows = await db.cnpThread.findMany({
    where: { accountId },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, code: true, employment: true, income: true, roundsUsed: true, facts: true, updatedAt: true },
  });
  return Promise.all(
    rows.map(async ({ facts: sealed, ...row }) => {
      const facts = await openFacts(sealed);
      return {
        id: row.id,
        code: row.code,
        employer: facts.find((fact) => fact.key === 'employer')?.value ?? null,
        roundsLeft: Math.max(0, CNP_FREE_ROUNDS - row.roundsUsed),
        started: facts.length > 0 || row.roundsUsed > 0,
        complete: facts.length > 0 && missingFacts(facts, row).length === 0,
        updatedAt: row.updatedAt,
      };
    }),
  );
}

/** One job with its messages and facts, opened for its owner. */
export async function threadView(db: Db, accountId: string, threadId: string) {
  const thread = await ownThread(db, accountId, threadId);
  const group = await db.cnpUnitGroup.findUnique({ where: { code: thread.code }, select: { teer: true, titleFr: true, titleEn: true } });
  const rows = await db.cnpMessage.findMany({ where: { threadId }, orderBy: { createdAt: 'asc' }, select: { id: true, role: true, status: true, body: true, createdAt: true } });
  const messages = await Promise.all(
    rows.map(async (row) =>
      row.role === 'USER'
        ? { id: row.id, role: 'USER' as const, status: row.status, user: await openJson(row.body, parseUser), round: null }
        : { id: row.id, role: 'ASSISTANT' as const, status: row.status, user: null, round: await openJson(row.body, parseRound) },
    ),
  );
  const facts = await openFacts(thread.facts);
  return {
    id: thread.id,
    code: thread.code,
    teer: group?.teer ?? null,
    titleFr: group?.titleFr ?? null,
    titleEn: group?.titleEn ?? null,
    employment: thread.employment,
    income: thread.income,
    english: thread.english,
    roundsLeft: Math.max(0, CNP_FREE_ROUNDS - thread.roundsUsed),
    facts,
    missing: missingFacts(facts, thread),
    messages,
  };
}

/**
 * « Envoyer · gratuit »: one free questions round on the Account's own job.
 * At most CNP_FREE_ROUNDS per job and CNP_DAILY_ROUNDS a day; one at a time.
 * The documents must be the Account's own imports. The round goes on in the
 * background (`runRound`); its imports are deleted once it is done.
 */
export async function startRound(db: Db, accountId: string, input: { threadId: string; text: string; importIds: string[] }, startJob: StartJob) {
  await requireConsent(db, accountId);
  await ownThread(db, accountId, input.threadId);
  const importIds = [...new Set(input.importIds)];
  const imports = importIds.length ? await db.aiImport.findMany({ where: { id: { in: importIds }, accountId }, select: { id: true, fileName: true } }) : [];
  if (imports.length !== importIds.length) throw new TRPCError({ code: 'NOT_FOUND' });

  const running = await db.cnpMessage.count({ where: { threadId: input.threadId, status: 'RUNNING' } });
  if (running > 0) throw new TRPCError({ code: 'CONFLICT', message: CNP_ERRORS.running });
  const today = await db.aiRun.count({ where: { accountId, action: CNP_ROUND_ACTION, createdAt: { gte: new Date(Date.now() - 86_400_000) }, status: { not: 'FAILED' } } });
  if (today >= CNP_DAILY_ROUNDS) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: CNP_ERRORS.daily });

  // Claimed now, so two rounds at once can't both take the last one.
  const { count } = await db.cnpThread.updateMany({ where: { id: input.threadId, accountId, roundsUsed: { lt: CNP_FREE_ROUNDS } }, data: { roundsUsed: { increment: 1 } } });
  if (count === 0) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: CNP_ERRORS.roundsUsed });

  const runId = randomUUID();
  await db.aiRun.create({ data: { id: runId, accountId, action: CNP_ROUND_ACTION } });
  const user = await db.cnpMessage.create({
    data: { threadId: input.threadId, role: 'USER', body: await sealJson({ text: input.text, files: imports.map((file) => file.fileName) } satisfies UserBody) },
    select: { id: true },
  });
  await db.cnpMessage.create({ data: { threadId: input.threadId, role: 'ASSISTANT', status: 'RUNNING', runId } });

  const job: CnpRoundJob = { runId, accountId, threadId: input.threadId, userMessageId: user.id, importIds };
  try {
    await startJob(job);
  } catch (error) {
    console.error('[cnp] could not start a round', runId, error);
    await failRound(job, db);
    throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
  }
  return { runId };
}

type ReadRound = (input: {
  code: string;
  title: string;
  text: string;
  files: RoundFile[];
}) => Promise<{ facts: Fact[]; inputTokens: number | null; outputTokens: number | null; latencyMs: number }>;
type OpenImport = (row: { objectKey: string; wrappedKey: string; iv: string; fileName: string; contentType: string }) => Promise<ArrayBuffer>;

/**
 * The round itself, in the workflow's one step: reads the documents and the
 * message, keeps what was found (sealed), closes the run. Nothing the Client
 * wrote leaves this step. Safe to run twice.
 */
export async function runRound(job: CnpRoundJob, deps: { db: Db; read: ReadRound; open: OpenImport }): Promise<void> {
  const { db } = deps;
  const message = await db.cnpMessage.findUnique({ where: { runId: job.runId }, select: { id: true, status: true } });
  if (!message || message.status !== 'RUNNING') return;
  const thread = await ownThread(db, job.accountId, job.threadId);
  const group = await knownCode(db, thread.code);
  const userRow = await db.cnpMessage.findFirst({ where: { id: job.userMessageId, threadId: job.threadId }, select: { body: true } });
  const user = await openJson(userRow?.body ?? null, parseUser);
  const rows = job.importIds.length
    ? await db.aiImport.findMany({
        where: { id: { in: job.importIds }, accountId: job.accountId },
        select: { objectKey: true, wrappedKey: true, iv: true, fileName: true, contentType: true },
      })
    : [];
  const files = await Promise.all(rows.map(async (row) => ({ fileName: row.fileName, bytes: new Uint8Array(await deps.open(row)) })));

  const result = await deps.read({ code: thread.code, title: group.titleFr, text: user?.text ?? '', files });
  const known = await openFacts(thread.facts);
  const facts = mergeFacts(known, result.facts);
  const round: RoundBody = { documents: files.length, found: result.facts, missing: missingFacts(facts, thread) };
  const [sealedFacts, sealedRound] = await Promise.all([sealJson(facts), sealJson(round)]);

  await db.$transaction(async (tx) => {
    const { count } = await tx.cnpMessage.updateMany({ where: { id: message.id, status: 'RUNNING' }, data: { status: 'SUCCEEDED', body: sealedRound } });
    if (count === 0) return;
    await tx.cnpThread.update({ where: { id: job.threadId }, data: { facts: sealedFacts } });
    await tx.aiRun.update({
      where: { id: job.runId },
      data: { status: 'SUCCEEDED', latencyMs: result.latencyMs, inputTokens: result.inputTokens, outputTokens: result.outputTokens, finishedAt: new Date() },
    });
  });
  metric('ai.run', 1, { action: CNP_ROUND_ACTION, outcome: 'success' });
  metric('ai.latency_ms', result.latencyMs, { action: CNP_ROUND_ACTION });
}

/** A round that did not finish: closed, and given back to the job. Safe twice. */
export async function failRound(job: CnpRoundJob, db?: Db): Promise<void> {
  const prisma = db ?? (await import('@/server/db/client')).prisma;
  const { count } = await prisma.cnpMessage.updateMany({ where: { runId: job.runId, status: 'RUNNING' }, data: { status: 'FAILED' } });
  await prisma.aiRun.updateMany({ where: { id: job.runId, status: 'RUNNING' }, data: { status: 'FAILED', failureCode: 'model_error', finishedAt: new Date() } });
  if (count === 0) return;
  await prisma.cnpThread.updateMany({ where: { id: job.threadId, roundsUsed: { gt: 0 } }, data: { roundsUsed: { decrement: 1 } } });
  metric('ai.run', 1, { action: CNP_ROUND_ACTION, outcome: 'failure' });
  console.error('[cnp] round failed', job.runId);
}

/** Answers to what is missing, kept as the Client's own facts. An empty answer is skipped. */
export async function answer(db: Db, accountId: string, input: { threadId: string; answers: { key: Fact['key']; value: string }[] }) {
  const thread = await ownThread(db, accountId, input.threadId);
  const given: Fact[] = input.answers.filter((a) => a.value).map((a) => ({ key: a.key, value: a.value, source: 'client' }));
  const facts = mergeFacts(await openFacts(thread.facts), given);
  await db.cnpThread.update({ where: { id: thread.id }, data: { facts: await sealJson(facts) } });
  return { facts, missing: missingFacts(facts, thread) };
}

/**
 * « Infos de l'emploi » saved as the owner left them: a kept value stays
 * where it came from unless it was changed, which makes it the Client's.
 */
export async function saveFacts(db: Db, accountId: string, input: { threadId: string; facts: { key: Fact['key']; value: string }[] }) {
  const thread = await ownThread(db, accountId, input.threadId);
  const known = new Map((await openFacts(thread.facts)).map((fact) => [fact.key, fact]));
  const facts = mergeFacts(
    [],
    input.facts.map((fact): Fact => {
      const before = known.get(fact.key);
      return { key: fact.key, value: fact.value, source: before && before.value === fact.value ? before.source : 'client' };
    }),
  );
  await db.cnpThread.update({ where: { id: thread.id }, data: { facts: await sealJson(facts) } });
  return { facts, missing: missingFacts(facts, thread) };
}

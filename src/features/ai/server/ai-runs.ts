import { randomUUID } from 'node:crypto';

import { TRPCError } from '@trpc/server';
import { metric } from '@vercel/functions';
import { gateway } from 'ai';

import { AI_ERRORS, FREE_RETOUCHES, type RetoucheInput } from '@/features/ai/lib/limits';
import type { AiResult } from '@/features/ai/server/ai-actions';
import type { AiJob } from '@/features/ai/server/ai-run-workflow';
import { CreditError, refund, spend } from '@/features/credits/server/ledger';
import type { TRPCContext } from '@/server/trpc/context';

type Db = TRPCContext['prisma'];
type StartJob = (job: AiJob) => Promise<unknown>;

/** The failure codes a run may keep; anything else is stored as `model_error`. */
const KNOWN_FAILURES = new Set<string>([AI_ERRORS.stale]);

/** The Account agreed to the AI notice, or the action is refused. */
export async function requireConsent(db: Db, accountId: string): Promise<void> {
  const account = await db.account.findUnique({ where: { id: accountId }, select: { aiConsentAt: true } });
  if (!account?.aiConsentAt) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: AI_ERRORS.consent });
}

/**
 * « Retouche » on the Account's own document: the passage must still be
 * there; the document's first FREE_RETOUCHES cost nothing, the next ones the
 * `RETOUCH` cost. The credits are spent here (so « pas assez de crédits » is
 * immediate), then the run goes on in the background. Returns its id.
 */
export async function startRetouche(db: Db, accountId: string, input: RetoucheInput, startJob: StartJob): Promise<{ runId: string; free: boolean }> {
  await requireConsent(db, accountId);
  const doc = await db.aiDocument.findFirst({ where: { id: input.documentId, accountId }, select: { id: true, content: true } });
  if (!doc) throw new TRPCError({ code: 'NOT_FOUND' });
  if (doc.content.slice(input.start, input.end) !== input.passage) throw new TRPCError({ code: 'CONFLICT', message: AI_ERRORS.stale });

  // Claimed now, so two Retouches at once can't both take the last free one.
  const claimed = await db.aiDocument.update({ where: { id: doc.id }, data: { retouchesUsed: { increment: 1 } }, select: { retouchesUsed: true } });
  const free = claimed.retouchesUsed <= FREE_RETOUCHES;
  const runId = randomUUID();
  await db.aiRun.create({ data: { id: runId, accountId, action: 'RETOUCH', documentId: doc.id } });

  const job: AiJob = {
    runId,
    accountId,
    action: 'RETOUCH',
    documentId: doc.id,
    free,
    input: { start: input.start, end: input.end, passage: input.passage, ...(input.instruction ? { instruction: input.instruction } : {}) },
    importIds: [],
  };
  try {
    const spent = await spend(db, { accountId, action: 'RETOUCH', run: runId, free });
    await db.aiRun.update({ where: { id: runId }, data: { credits: spent.credits } });
  } catch (error) {
    await failRun(job, error instanceof CreditError ? error.reason : 'spend_failed', db);
    if (error instanceof CreditError) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: error.reason });
    throw error;
  }
  try {
    await startJob(job);
  } catch (error) {
    console.error('[ai] could not start a run', runId, error);
    await failRun(job, 'start_failed', db);
    throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
  }
  return { runId, free };
}

/**
 * Puts the rewritten passage in place, if the document still holds it there,
 * and closes the run. False when the document changed meanwhile.
 */
export async function saveResult(job: AiJob, result: AiResult, db?: Db): Promise<boolean> {
  const prisma = db ?? (await import('@/server/db/client')).prisma;
  const saved = await prisma.$transaction(async (tx) => {
    const run = await tx.aiRun.findUnique({ where: { id: job.runId }, select: { status: true } });
    if (run?.status === 'SUCCEEDED') return true;
    const doc = await tx.aiDocument.findFirst({ where: { id: job.documentId, accountId: job.accountId }, select: { content: true } });
    if (!doc || doc.content.slice(job.input.start, job.input.end) !== job.input.passage || !result.text) return false;
    const content = doc.content.slice(0, job.input.start) + result.text + doc.content.slice(job.input.end);
    await tx.aiDocument.update({ where: { id: job.documentId }, data: { content } });
    await tx.aiRun.update({
      where: { id: job.runId },
      data: { status: 'SUCCEEDED', latencyMs: result.latencyMs, inputTokens: result.inputTokens, outputTokens: result.outputTokens, finishedAt: new Date() },
    });
    return true;
  });
  if (!saved) return false;
  metric('ai.run', 1, { action: job.action, outcome: 'success' });
  metric('ai.latency_ms', result.latencyMs, { action: job.action });
  await recordCost(prisma, job, result.generationId);
  return true;
}

/** What the Gateway charged for the run, for the dashboard. Best effort: never fails a run. */
async function recordCost(prisma: Db, job: AiJob, generationId: string | null): Promise<void> {
  if (!generationId) return;
  try {
    const info = await gateway.getGenerationInfo({ id: generationId });
    await prisma.aiRun.update({ where: { id: job.runId }, data: { costUsd: info.totalCost } });
    metric('ai.cost_usd', info.totalCost, { action: job.action });
  } catch (error) {
    console.warn('[ai] could not read the run cost', job.runId, error instanceof Error ? error.message : error);
  }
}

/**
 * A run that did not succeed: its credits come back (`refund:<runId>`), a free
 * Retouche is given back to the document, and the run is closed. Safe twice.
 */
export async function failRun(job: AiJob, reason: string, db?: Db): Promise<void> {
  const prisma = db ?? (await import('@/server/db/client')).prisma;
  const { count } = await prisma.aiRun.updateMany({
    where: { id: job.runId, status: 'RUNNING' },
    data: { status: 'FAILED', failureCode: KNOWN_FAILURES.has(reason) || reason.startsWith('INSUFFICIENT') || reason.startsWith('CREDIT_') ? reason : 'model_error', finishedAt: new Date() },
  });
  await refund(prisma, job.runId);
  if (count === 0) return;
  // The claim taken at the start: a failed Retouche doesn't use up the document's quota.
  await prisma.aiDocument.updateMany({ where: { id: job.documentId, retouchesUsed: { gt: 0 } }, data: { retouchesUsed: { decrement: 1 } } });
  metric('ai.run', 1, { action: job.action, outcome: 'failure' });
  if (!KNOWN_FAILURES.has(reason)) console.error('[ai] run failed', job.runId, reason);
}

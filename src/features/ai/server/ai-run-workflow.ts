import { FatalError } from 'workflow';

import { AI_ERRORS } from '@/features/ai/lib/limits';

/**
 * The durable run of an Action IA (Vercel Workflow, #196). The credits were
 * already spent as `spend:<runId>` when the run was accepted; here the model
 * is called (retried on a transient failure), the result saved, and on any
 * final failure the credits are given back as `refund:<runId>`. Imported
 * files are deleted whatever happens. Each step is safe to run twice.
 */
export type AiJob = {
  runId: string;
  accountId: string;
  action: 'RETOUCH';
  documentId: string;
  /** Whether this run was free (one of the document's first Retouches). */
  free: boolean;
  input: { start: number; end: number; passage: string; instruction?: string };
  importIds: string[];
};

export async function aiRunWorkflow(job: AiJob): Promise<{ ok: boolean }> {
  'use workflow';
  try {
    const result = await generateStep(job);
    await saveStep(job, result);
    return { ok: true };
  } catch (error) {
    await failStep(job, error instanceof Error ? error.message : 'unknown');
    return { ok: false };
  } finally {
    if (job.importIds.length) await deleteImportsStep(job.importIds);
  }
}

async function generateStep(job: AiJob) {
  'use step';
  const { generateFor } = await import('@/features/ai/server/ai-actions');
  return generateFor(job);
}

async function saveStep(job: AiJob, result: Awaited<ReturnType<typeof generateStep>>) {
  'use step';
  const { saveResult } = await import('@/features/ai/server/ai-runs');
  const saved = await saveResult(job, result);
  // The document changed while the model wrote: nothing to retry, the credits come back.
  if (!saved) throw new FatalError(AI_ERRORS.stale);
}

async function failStep(job: AiJob, reason: string) {
  'use step';
  const { failRun } = await import('@/features/ai/server/ai-runs');
  await failRun(job, reason);
}

async function deleteImportsStep(importIds: string[]) {
  'use step';
  const { deleteImports } = await import('@/features/ai/server/ai-imports');
  await deleteImports(importIds);
}

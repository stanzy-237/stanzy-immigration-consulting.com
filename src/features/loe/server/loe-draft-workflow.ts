import type { LoeDraftJob } from '@/features/loe/server/loe-letters';

/**
 * The durable writing of a Lettre explicative (Vercel Workflow, #198). One
 * step reads, writes and saves, so the Client's text, the documents and the
 * letter never cross a step boundary (the workflow's log keeps only ids). A
 * final failure gives the credits back; the imports are deleted whatever
 * happens.
 */
export async function loeDraftWorkflow(job: LoeDraftJob): Promise<{ ok: boolean }> {
  'use workflow';
  try {
    await draftStep(job);
    return { ok: true };
  } catch {
    await failStep(job);
    return { ok: false };
  } finally {
    if (job.importIds.length) await deleteImportsStep(job.importIds);
  }
}

async function draftStep(job: LoeDraftJob): Promise<void> {
  'use step';
  const [{ prisma }, { runDraft }, { writeLetter }, { openEncryptedFile }] = await Promise.all([
    import('@/server/db/client'),
    import('@/features/loe/server/loe-letters'),
    import('@/features/loe/server/loe-write'),
    import('@/features/dossiers/server/dossier-files'),
  ]);
  await runDraft(job, { db: prisma, write: writeLetter, open: openEncryptedFile });
}

async function failStep(job: LoeDraftJob): Promise<void> {
  'use step';
  const { failDraft } = await import('@/features/loe/server/loe-letters');
  await failDraft(job);
}

async function deleteImportsStep(importIds: string[]): Promise<void> {
  'use step';
  const { deleteImports } = await import('@/features/ai/server/ai-imports');
  await deleteImports(importIds);
}

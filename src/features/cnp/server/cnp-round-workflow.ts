import type { CnpRoundJob } from '@/features/cnp/server/cnp-threads';

/**
 * The durable questions round of a Fil CNP (Vercel Workflow, #197). One step
 * reads and saves, so the documents and what was found never cross a step
 * boundary (the workflow's log keeps only ids). A final failure gives the
 * round back; the imports are deleted whatever happens.
 */
export async function cnpRoundWorkflow(job: CnpRoundJob): Promise<{ ok: boolean }> {
  'use workflow';
  try {
    await roundStep(job);
    return { ok: true };
  } catch {
    await failStep(job);
    return { ok: false };
  } finally {
    if (job.importIds.length) await deleteImportsStep(job.importIds);
  }
}

async function roundStep(job: CnpRoundJob): Promise<void> {
  'use step';
  const [{ prisma }, { runRound }, { readRound }, { openEncryptedFile }] = await Promise.all([
    import('@/server/db/client'),
    import('@/features/cnp/server/cnp-threads'),
    import('@/features/cnp/server/cnp-round'),
    import('@/features/dossiers/server/dossier-files'),
  ]);
  await runRound(job, { db: prisma, read: readRound, open: openEncryptedFile });
}

async function failStep(job: CnpRoundJob): Promise<void> {
  'use step';
  const { failRound } = await import('@/features/cnp/server/cnp-threads');
  await failRound(job);
}

async function deleteImportsStep(importIds: string[]): Promise<void> {
  'use step';
  const { deleteImports } = await import('@/features/ai/server/ai-imports');
  await deleteImports(importIds);
}

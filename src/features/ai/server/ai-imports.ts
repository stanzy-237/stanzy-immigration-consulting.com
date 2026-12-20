import { TRPCError } from '@trpc/server';
import { PDFDocument } from 'pdf-lib';

import { AI_ERRORS, IMPORT_MAX_PAGES, IMPORT_TTL_HOURS, importPrefix } from '@/features/ai/lib/limits';
import { acceptEncryptedUpload, deleteFiles, openEncryptedFile, prepareEncryptedUpload } from '@/features/dossiers/server/dossier-files';
import type { TRPCContext } from '@/server/trpc/context';

type Db = TRPCContext['prisma'];
type ImportFile = { objectKey: string; key: string; iv: string; fileName: string; contentType: 'application/pdf'; size: number };

/** Where the browser sends an imported file, already compressed and encrypted. */
export const prepareImport = (accountId: string) => prepareEncryptedUpload(importPrefix(accountId));

/**
 * Records an imported PDF once the server has read it: under the Account's
 * own folder, at most IMPORT_MAX_PAGES pages. A refused file that no row
 * holds is removed at once; it was the Account's own upload.
 */
export async function acceptImport(db: Db, accountId: string, file: ImportFile): Promise<{ id: string; pages: number }> {
  const prefix = importPrefix(accountId);
  const wrappedKey = await acceptEncryptedUpload(file, prefix, { direct: true });
  const refuse = async (message: string) => {
    const held = await db.aiImport.findUnique({ where: { objectKey: file.objectKey }, select: { id: true } });
    if (!held) await deleteFiles([file.objectKey]).catch(() => undefined);
    throw new TRPCError({ code: 'BAD_REQUEST', message });
  };
  let pages: number;
  try {
    const bytes = await openEncryptedFile({ objectKey: file.objectKey, wrappedKey, iv: file.iv, fileName: file.fileName, contentType: file.contentType });
    pages = (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
  } catch {
    return refuse(AI_ERRORS.unreadable);
  }
  if (pages > IMPORT_MAX_PAGES) return refuse(AI_ERRORS.tooManyPages);
  const row = await db.aiImport.create({
    data: { accountId, objectKey: file.objectKey, wrappedKey, iv: file.iv, fileName: file.fileName, contentType: file.contentType, size: file.size, pages },
    select: { id: true, pages: true },
  });
  return row;
}

/** Deletes imports and their files, once their action is done. */
export async function deleteImports(ids: string[], db?: Db): Promise<void> {
  const prisma = db ?? (await import('@/server/db/client')).prisma;
  const rows = await prisma.aiImport.findMany({ where: { id: { in: ids } }, select: { id: true, objectKey: true } });
  if (rows.length === 0) return;
  await deleteFiles(rows.map((r) => r.objectKey));
  await prisma.aiImport.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
}

/** Imports left behind (no action started) after IMPORT_TTL_HOURS: deleted by the daily purge. */
export async function purgeImports(db: Db, now = new Date()): Promise<number> {
  const old = await db.aiImport.findMany({ where: { createdAt: { lt: new Date(now.getTime() - IMPORT_TTL_HOURS * 3_600_000) } }, select: { id: true } });
  await deleteImports(old.map((r) => r.id), db);
  return old.length;
}

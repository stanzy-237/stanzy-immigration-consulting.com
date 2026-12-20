import { PDFDocument } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { acceptImport } from '@/features/ai/server/ai-imports';
import type { TRPCContext } from '@/server/trpc/context';

const store = vi.hoisted(() => ({ bytes: new Uint8Array() as Uint8Array<ArrayBufferLike>, deleted: [] as string[] }));
vi.mock('@/features/dossiers/server/dossier-files', () => ({
  acceptEncryptedUpload: vi.fn(async (file: { objectKey: string }, prefix: string) => {
    if (!file.objectKey.startsWith(prefix)) throw new Error('DOCUMENT_FILE_INVALID');
    return 'wrapped';
  }),
  openEncryptedFile: vi.fn(async () => store.bytes.buffer),
  deleteFiles: vi.fn(async (keys: string[]) => void store.deleted.push(...keys)),
  prepareEncryptedUpload: vi.fn(),
}));

async function pdfWith(pages: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) pdf.addPage();
  return pdf.save();
}

const rows: Record<string, unknown>[] = [];
const db = {
  aiImport: {
    findUnique: async () => null,
    create: async ({ data }: { data: Record<string, unknown> }) => (rows.push(data), { id: 'imp_1', pages: data.pages }),
  },
} as unknown as TRPCContext['prisma'];
const file = (key = 'ai-imports/acc_1/abc.bin') => ({ objectKey: key, key: 'k', iv: 'iv', fileName: 'releve.pdf', contentType: 'application/pdf' as const, size: 1000 });

beforeEach(() => {
  rows.length = 0;
  store.deleted = [];
});

describe('importing a file for an Outil IA', () => {
  it('keeps a PDF of at most 20 pages', async () => {
    store.bytes = await pdfWith(20);
    await expect(acceptImport(db, 'acc_1', file())).resolves.toEqual({ id: 'imp_1', pages: 20 });
  });

  it('refuses one of 40 pages with a clear reason, and removes the upload', async () => {
    store.bytes = await pdfWith(40);
    await expect(acceptImport(db, 'acc_1', file())).rejects.toThrow('IMPORT_TOO_MANY_PAGES');
    expect(store.deleted).toEqual(['ai-imports/acc_1/abc.bin']);
    expect(rows).toHaveLength(0);
  });

  it('refuses what is not a readable PDF', async () => {
    store.bytes = new TextEncoder().encode('not a pdf') as Uint8Array;
    await expect(acceptImport(db, 'acc_1', file())).rejects.toThrow('IMPORT_UNREADABLE');
  });

  it("refuses a key outside the Account's own folder", async () => {
    await expect(acceptImport(db, 'acc_1', file('ai-imports/acc_2/abc.bin'))).rejects.toThrow();
  });
});

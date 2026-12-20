import { PDFDocument } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';

import { documentDocx, documentPdf, exportName } from '@/features/ai/server/document-export';

const session = vi.hoisted(() => ({ account: { id: 'acc_1' } as { id: string } | null }));
vi.mock('@/server/auth/session', () => ({ getCurrentSession: async () => (session.account ? { account: session.account } : null) }));
vi.mock('@/server/db/client', () => ({
  prisma: {
    aiDocument: {
      findFirst: async ({ where }: { where: { id: string; accountId: string } }) =>
        where.id === 'doc_1' && where.accountId === 'acc_1' ? { title: 'CV — Aminata', content: 'Ligne 1\n\nLigne 2' } : null,
    },
  },
}));

const doc = { title: 'Lettre', content: `Madame, Monsieur,\n\n${'Une phrase assez longue pour passer à la ligne. '.repeat(400)}\n\n« Merci » ✅` };

describe('exporting a document', () => {
  it('draws a PDF over several pages, dropping what the font cannot draw', async () => {
    const pdf = await PDFDocument.load(await documentPdf(doc));
    expect(pdf.getPageCount()).toBeGreaterThan(1);
    expect(pdf.getTitle()).toBe('Lettre');
  });

  it('writes a Word file (a zip)', async () => {
    const bytes = await documentDocx(doc);
    expect([...bytes.slice(0, 2)]).toEqual([0x50, 0x4b]);
  });

  it('names the file safely', () => {
    expect(exportName('CV — Aminata Diallo / 2026')).toBe('CV-Aminata-Diallo-2026');
    expect(exportName('***')).toBe('document');
  });

  it("serves only the Account's own document", async () => {
    const { GET } = await import('@/features/ai/server/export-route');
    const call = (id: string, format = 'pdf') => GET(new Request(`http://x/api/ai/documents/${id}/export?format=${format}`), { params: Promise.resolve({ id }) });
    expect((await call('doc_1')).headers.get('Content-Type')).toBe('application/pdf');
    expect((await call('doc_1', 'docx')).headers.get('Content-Disposition')).toContain('CV-Aminata.docx');
    expect((await call('doc_2')).status).toBe(404);
    expect((await call('doc_1', 'html')).status).toBe(404);
    session.account = { id: 'acc_2' };
    expect((await call('doc_1')).status).toBe(404);
    session.account = null;
    expect((await call('doc_1')).status).toBe(401);
  });
});

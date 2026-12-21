import { describe, expect, it, vi } from 'vitest';

import { bodyFromText, type DocumentBody } from '@/features/ai/lib/document-body';
import type { TRPCContext } from '@/server/trpc/context';
import { createCaller } from '@/server/trpc/root';

vi.mock('@/server/bot-check', () => ({ isBotRequest: vi.fn(async () => false) }));
vi.mock('@vercel/functions', () => ({ metric: vi.fn() }));

type Row = { id: string; accountId: string; title: string; content: string; body: unknown; retouchesUsed: number; action: string; updatedAt: Date };

function fakeDatabase() {
  const docs: Row[] = [
    { id: 'doc_1', accountId: 'acc_1', title: 'Lettre', content: 'Bonjour.', body: null, retouchesUsed: 1, action: 'MANUAL', updatedAt: new Date() },
    { id: 'doc_2', accountId: 'acc_2', title: 'Autre', content: 'Privé.', body: null, retouchesUsed: 0, action: 'MANUAL', updatedAt: new Date() },
  ];
  const mine = (where: { id: string; accountId: string }) => docs.filter((d) => d.id === where.id && d.accountId === where.accountId);
  return {
    docs,
    aiDocument: {
      findFirst: async ({ where }: { where: { id: string; accountId: string } }) => mine(where)[0] ?? null,
      updateMany: async ({ where, data }: { where: { id: string; accountId: string }; data: Partial<Row> }) => {
        const hit = mine(where);
        for (const doc of hit) Object.assign(doc, data);
        return { count: hit.length };
      },
    },
  };
}

const callerFor = (db: ReturnType<typeof fakeDatabase>, accountId: string) =>
  createCaller({ prisma: db, session: { account: { id: accountId, name: 'Aminata Diallo', email: 'a@example.com', emailVerified: true, role: 'MEMBER' } }, headers: new Headers() } as unknown as TRPCContext).ai
    .documents;

const formatted: DocumentBody = {
  version: 1,
  settings: { font: 'times', size: 12, spacing: 1.5 },
  doc: {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: [{ type: 'text', text: 'Objet' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Je suis ', marks: [{ type: 'bold' }] }, { type: 'text', text: 'infirmière.' }] },
    ],
  },
};

describe('ai.documents', () => {
  it('saves the body and derives the plain text the AI reads on the server', async () => {
    const db = fakeDatabase();
    await callerFor(db, 'acc_1').save({ id: 'doc_1', title: 'Lettre · Permis', body: formatted });
    expect(db.docs[0]).toMatchObject({ title: 'Lettre · Permis', content: 'Objet\n\nJe suis infirmière.', body: formatted });
  });

  it("refuses another Account's document, and leaves it as it was", async () => {
    const db = fakeDatabase();
    await expect(callerFor(db, 'acc_1').save({ id: 'doc_2', title: 'Pris', body: formatted })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(callerFor(db, 'acc_1').get({ id: 'doc_2' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(db.docs[1]).toMatchObject({ title: 'Autre', content: 'Privé.' });
  });

  it('refuses a body outside the format (unknown node, script in a signature)', async () => {
    const db = fakeDatabase();
    const caller = callerFor(db, 'acc_1');
    const iframe = { ...formatted, doc: { type: 'doc', content: [{ type: 'iframe', attrs: { src: 'https://example.com' } }] } };
    await expect(caller.save({ id: 'doc_1', title: 'X', body: iframe as never })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    const signature = { ...formatted, doc: { type: 'doc', content: [{ type: 'signature', attrs: { src: 'javascript:alert(1)', width: 180, align: null } }] } };
    await expect(caller.save({ id: 'doc_1', title: 'X', body: signature as never })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(db.docs[0]!.content).toBe('Bonjour.');
  });

  it('reads a plain-text document as paragraphs, with the free Retouches left', async () => {
    const doc = await callerFor(fakeDatabase(), 'acc_1').get({ id: 'doc_1' });
    expect(doc.body).toEqual(bodyFromText('Bonjour.'));
    expect(doc.freeRetouchesLeft).toBe(2);
  });
});

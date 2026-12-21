import { beforeEach, describe, expect, it, vi } from 'vitest';

import { aiRunWorkflow, type AiJob } from '@/features/ai/server/ai-run-workflow';
import type { TRPCContext } from '@/server/trpc/context';
import { createCaller } from '@/server/trpc/root';

vi.mock('@/server/bot-check', () => ({ isBotRequest: vi.fn(async () => false) }));
vi.mock('@vercel/functions', () => ({ metric: vi.fn() }));

/** Seam: the model behind the Gateway. */
const model = vi.hoisted(() => ({ next: 'Texte retouché.' as string | Error }));
vi.mock('ai', () => ({
  generateText: vi.fn(async () => {
    if (model.next instanceof Error) throw model.next;
    return { text: model.next, usage: { inputTokens: 40, outputTokens: 8 }, providerMetadata: {} };
  }),
  gateway: { getGenerationInfo: vi.fn() },
}));

/** Seam: Workflow runs the job inline, as its steps would. */
const jobs = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('workflow/api', () => ({ start: vi.fn(async (_wf: unknown, [job]: [AiJob]) => runInline(job)) }));
vi.mock('@/server/db/client', () => ({
  get prisma() {
    return jobs.db;
  },
}));
vi.mock('@/features/ai/server/ai-imports', async (original) => ({ ...(await original<typeof import('@/features/ai/server/ai-imports')>()), deleteImports: vi.fn(async () => {}) }));
const runInline = (job: AiJob) => aiRunWorkflow(job);

// Arbitrary: real costs live only in the Tableau de bord.
const COST = 7;
const CONTENT = 'Bonjour.\n\nJe suis développeuse depuis cinq ans.';
const PASSAGE = 'Je suis développeuse depuis cinq ans.';
const START = CONTENT.indexOf(PASSAGE);

type Row = Record<string, unknown> & { id: string };

function fakeDatabase({ consented = true, balance = 50 } = {}) {
  const account = { id: 'acc_1', aiConsentAt: consented ? new Date() : null };
  const docs: Row[] = [{ id: 'doc_1', accountId: 'acc_1', title: 'CV', action: 'MANUAL', content: CONTENT, retouchesUsed: 0, updatedAt: new Date() }];
  const runs: Row[] = [];
  const entries: Row[] = [{ id: 'e0', accountId: 'acc_1', delta: balance, reference: 'seed', kind: 'GIFT' }];
  const match = (row: Row, where: Record<string, unknown> = {}) =>
    Object.entries(where).every(([k, v]) => (v && typeof v === 'object' && 'gt' in (v as object) ? (row[k] as number) > (v as { gt: number }).gt : row[k] === v));
  const db = {
    account: { findUnique: async () => account, updateMany: async () => ((account.aiConsentAt ??= new Date()), { count: 1 }) },
    aiDocument: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => docs.find((d) => match(d, where)) ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const doc = docs.find((d) => d.id === where.id)!;
        const inc = data.retouchesUsed as { increment?: number } | undefined;
        if (inc?.increment) doc.retouchesUsed = (doc.retouchesUsed as number) + inc.increment;
        else Object.assign(doc, data);
        return doc;
      },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const hit = docs.filter((d) => match(d, where));
        for (const d of hit) {
          const dec = data.retouchesUsed as { decrement?: number } | undefined;
          if (dec?.decrement) d.retouchesUsed = (d.retouchesUsed as number) - dec.decrement;
          else Object.assign(d, data);
        }
        return { count: hit.length };
      },
    },
    aiRun: {
      create: async ({ data }: { data: Row }) => (runs.push({ status: 'RUNNING', credits: 0, ...data }), data),
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) =>
        Object.assign(
          runs.find((r) => r.id === where.id)!,
          data,
        ),
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const hit = runs.filter((r) => match(r, where));
        for (const r of hit) Object.assign(r, data);
        return { count: hit.length };
      },
      findUnique: async ({ where }: { where: { id: string } }) => runs.find((r) => r.id === where.id) ?? null,
      findFirst: async ({ where }: { where: Record<string, unknown> }) => runs.find((r) => match(r, where)) ?? null,
    },
    creditActionCost: { findUnique: async () => ({ action: 'RETOUCH', credits: COST }) },
    creditEntry: {
      aggregate: async ({ where }: { where: { accountId: string } }) => ({
        _sum: { delta: entries.filter((e) => e.accountId === where.accountId).reduce((n, e) => n + (e.delta as number), 0) },
      }),
      findUnique: async ({ where }: { where: { reference: string } }) => entries.find((e) => e.reference === where.reference) ?? null,
      create: async ({ data }: { data: Row }) => (entries.push({ ...data, id: `e${entries.length}` }), data),
      createMany: async ({ data }: { data: Row[] }) => {
        let count = 0;
        for (const line of data) {
          if (entries.some((e) => e.reference === line.reference)) continue;
          entries.push({ ...line, id: `e${entries.length}` });
          count++;
        }
        return { count };
      },
    },
    $executeRaw: async () => 0,
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  jobs.db = db;
  return { db: db as unknown as TRPCContext['prisma'], docs, runs, entries, account };
}

const callerFor = (db: TRPCContext['prisma'], accountId = 'acc_1') =>
  createCaller({
    prisma: db,
    session: { account: { id: accountId, name: 'Aminata Diallo', email: 'a@example.com', emailVerified: true, role: 'MEMBER' } },
    headers: new Headers(),
  } as unknown as TRPCContext).ai;

const retouche = { documentId: 'doc_1', start: START, end: START + PASSAGE.length, passage: PASSAGE };
const balanceOf = (entries: Row[]) => entries.reduce((n, e) => n + (e.delta as number), 0);

beforeEach(() => {
  vi.clearAllMocks();
  model.next = 'Texte retouché.';
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('Retouche through the Gateway', () => {
  it('refuses before the Account agreed to the AI notice, then runs once it has', async () => {
    const { db } = fakeDatabase({ consented: false });
    await expect(callerFor(db).retouche(retouche)).rejects.toThrow('AI_CONSENT_REQUIRED');
    await callerFor(db).consent();
    await expect(callerFor(db).retouche(retouche)).resolves.toMatchObject({ free: true });
  });

  it("another Account's document does not exist for this one", async () => {
    const { db } = fakeDatabase();
    await expect(callerFor(db, 'acc_2').retouche(retouche)).rejects.toThrow();
  });

  it('returns the rewritten passage on the run and leaves the document to the editor; the first three per document are free, the next one is debited', async () => {
    const { db, docs, entries, runs } = fakeDatabase();
    for (let i = 0; i < 3; i++) {
      const { runId } = await callerFor(db).retouche(retouche);
      await expect(callerFor(db).run({ runId })).resolves.toMatchObject({ status: 'SUCCEEDED', output: 'Texte retouché.' });
    }
    expect(balanceOf(entries)).toBe(50);
    expect(docs[0]!.content).toBe(CONTENT);

    const fourth = await callerFor(db).retouche(retouche);
    expect(fourth.free).toBe(false);
    expect(balanceOf(entries)).toBe(50 - COST);
    expect(runs.every((r) => r.status === 'SUCCEEDED')).toBe(true);
  });

  it('refuses a passage that spans two paragraphs', async () => {
    const { db } = fakeDatabase();
    await expect(callerFor(db).retouche({ documentId: 'doc_1', start: 0, end: CONTENT.length, passage: CONTENT })).rejects.toThrow();
  });

  it('gives the credits back when the model fails, and the free Retouche is not used up', async () => {
    const { db, docs, entries, runs } = fakeDatabase();
    docs[0]!.retouchesUsed = 3;
    model.next = new Error('gateway down');
    const { runId } = await callerFor(db).retouche(retouche);
    expect(runs[0]).toMatchObject({ id: runId, status: 'FAILED', failureCode: 'model_error' });
    expect(balanceOf(entries)).toBe(50);
    expect(entries.map((e) => e.kind)).toEqual(['GIFT', 'SPEND', 'REFUND']);
    expect(docs[0]!.retouchesUsed).toBe(3);
    expect(docs[0]!.content).toBe(CONTENT);
  });

  it('refuses at once without enough credits, and a passage that no longer matches', async () => {
    const { db, docs } = fakeDatabase({ balance: 1 });
    docs[0]!.retouchesUsed = 3;
    await expect(callerFor(db).retouche(retouche)).rejects.toThrow('INSUFFICIENT_CREDITS');
    await expect(callerFor(db).retouche({ ...retouche, passage: 'Je suis developpeuse depuis cinq ans.' })).rejects.toThrow('PASSAGE_CHANGED');
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CNP_DAILY_ROUNDS, CNP_ERRORS, CNP_FREE_ROUNDS, type Fact, mergeFacts, missingFacts } from '@/features/cnp/lib/cnp-thread';
import { NEVER_INVENT, ROUND_SYSTEM } from '@/features/cnp/server/cnp-round';
import { cnpRoundWorkflow } from '@/features/cnp/server/cnp-round-workflow';
import type { CnpRoundJob } from '@/features/cnp/server/cnp-threads';
import type { TRPCContext } from '@/server/trpc/context';
import { createCaller } from '@/server/trpc/root';

vi.stubEnv('DOSSIER_FILES_KEY', 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=');
vi.mock('@/server/bot-check', () => ({ isBotRequest: vi.fn(async () => false) }));
vi.mock('@vercel/functions', () => ({ metric: vi.fn() }));

/** Seam: the model behind the Gateway. */
const model = vi.hoisted(() => ({ next: null as unknown, calls: [] as unknown[] }));
vi.mock('ai', async (original) => ({
  ...(await original<typeof import('ai')>()),
  generateText: vi.fn(async (call: unknown) => {
    model.calls.push(call);
    if (model.next instanceof Error) throw model.next;
    return { output: model.next, usage: { inputTokens: 900, outputTokens: 60 } };
  }),
}));

/** Seam: Workflow runs the job inline, as its steps would. */
const jobs = vi.hoisted(() => ({ db: null as unknown, started: [] as unknown[] }));
vi.mock('workflow/api', () => ({
  start: vi.fn(async (_wf: unknown, [job]: [CnpRoundJob]) => {
    jobs.started.push(job);
    return cnpRoundWorkflow(job);
  }),
}));
vi.mock('@/server/db/client', () => ({
  get prisma() {
    return jobs.db;
  },
}));
const deleted = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock('@/features/ai/server/ai-imports', async (original) => ({
  ...(await original<typeof import('@/features/ai/server/ai-imports')>()),
  deleteImports: vi.fn(async (ids: string[]) => void deleted.ids.push(...ids)),
}));
vi.mock('@/features/dossiers/server/dossier-files', async (original) => ({
  ...(await original<typeof import('@/features/dossiers/server/dossier-files')>()),
  openEncryptedFile: vi.fn(async () => new TextEncoder().encode('%PDF-1.7').buffer),
}));

type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;

/** A tiny Prisma: equality, `in`, `lt`, `gt`, `gte`, `not` — what these procedures use. */
function matches(row: Row, where: Where = {}): boolean {
  return Object.entries(where).every(([field, cond]) => {
    const value = row[field];
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      const c = cond as { in?: unknown[]; lt?: number; gt?: number; gte?: Date; not?: unknown };
      if (c.in && !c.in.includes(value)) return false;
      if (c.lt !== undefined && !((value as number) < c.lt)) return false;
      if (c.gt !== undefined && !((value as number) > c.gt)) return false;
      if (c.gte !== undefined && !((value as Date) >= c.gte)) return false;
      if ('not' in c && value === c.not) return false;
      return true;
    }
    return value === cond;
  });
}

function apply(row: Row, data: Record<string, unknown>) {
  for (const [field, value] of Object.entries(data)) {
    if (value && typeof value === 'object' && 'increment' in value) row[field] = (row[field] as number) + (value as { increment: number }).increment;
    else if (value && typeof value === 'object' && 'decrement' in value) row[field] = (row[field] as number) - (value as { decrement: number }).decrement;
    else row[field] = value;
  }
}

function table(rows: Row[], defaults: () => Record<string, unknown> = () => ({})) {
  let n = 0;
  return {
    rows,
    findFirst: async ({ where }: { where?: Where }) => rows.find((r) => matches(r, where)) ?? null,
    findUnique: async ({ where }: { where?: Where }) => rows.find((r) => matches(r, where)) ?? null,
    findMany: async ({ where }: { where?: Where } = {}) => rows.filter((r) => matches(r, where)),
    count: async ({ where }: { where?: Where } = {}) => rows.filter((r) => matches(r, where)).length,
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const row = { id: `row_${++n}`, createdAt: new Date(Date.now() + n), updatedAt: new Date(), ...defaults(), ...data } as Row;
      rows.push(row);
      return row;
    },
    update: async ({ where, data }: { where: Where; data: Record<string, unknown> }) => {
      const row = rows.find((r) => matches(r, where));
      if (!row) throw new Error('not found');
      apply(row, data);
      return row;
    },
    updateMany: async ({ where, data }: { where: Where; data: Record<string, unknown> }) => {
      const hit = rows.filter((r) => matches(r, where));
      for (const row of hit) apply(row, data);
      return { count: hit.length };
    },
    deleteMany: async ({ where }: { where: Where }) => {
      const hit = rows.filter((r) => matches(r, where));
      for (const row of hit) rows.splice(rows.indexOf(row), 1);
      return { count: hit.length };
    },
  };
}

function fakeDatabase({ consented = true } = {}) {
  const db = {
    account: table([
      { id: 'acc_1', aiConsentAt: consented ? new Date() : null },
      { id: 'acc_2', aiConsentAt: new Date() },
    ]),
    cnpUnitGroup: table([{ id: '33102', code: '33102', teer: 3, titleFr: 'Aides-soignants', titleEn: 'Nurse aides' }]),
    cnpThread: table(
      [
        { id: 'th_1', accountId: 'acc_1', code: '33102', employment: 'CURRENT', income: false, english: false, roundsUsed: 0, facts: null, updatedAt: new Date() },
        { id: 'th_2', accountId: 'acc_2', code: '33102', employment: null, income: false, english: false, roundsUsed: 0, facts: null, updatedAt: new Date() },
      ],
      () => ({ roundsUsed: 0, facts: null }),
    ),
    cnpMessage: table([], () => ({ status: 'SUCCEEDED', runId: null, body: null })),
    aiRun: table([], () => ({ status: 'RUNNING' })),
    aiImport: table([
      { id: 'imp_1', accountId: 'acc_1', objectKey: 'ai-imports/acc_1/a.bin', wrappedKey: 'w', iv: 'i', fileName: 'fiche-de-poste.pdf', contentType: 'application/pdf' },
      { id: 'imp_2', accountId: 'acc_2', objectKey: 'ai-imports/acc_2/b.bin', wrappedKey: 'w', iv: 'i', fileName: 'autre.pdf', contentType: 'application/pdf' },
    ]),
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(db),
  };
  return db;
}

const callerFor = (db: ReturnType<typeof fakeDatabase>, accountId: string) =>
  createCaller({
    prisma: db,
    session: { account: { id: accountId, name: 'Aminata Diallo', email: 'a@example.com', emailVerified: true, role: 'MEMBER' } },
    headers: new Headers(),
  } as unknown as TRPCContext).cnp.threads;

let db: ReturnType<typeof fakeDatabase>;
beforeEach(() => {
  db = fakeDatabase();
  jobs.db = db;
  jobs.started = [];
  deleted.ids = [];
  model.calls = [];
  model.next = {
    facts: [
      { key: 'employer', value: 'Clinique de l’Espérance SARL', source: 'document' },
      { key: 'jobTitle', value: 'Aide-soignante de nuit', source: 'message' },
    ],
  };
});

describe('cnp.threads · owner only', () => {
  it("refuses another Account's job, whatever the procedure", async () => {
    const mine = callerFor(db, 'acc_1');
    await expect(mine.get({ threadId: 'th_2' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(mine.answer({ threadId: 'th_2', answers: [{ key: 'salary', value: '1' }] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(mine.saveFacts({ threadId: 'th_2', facts: [] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(mine.setOptions({ threadId: 'th_2', employment: 'PAST', income: true, english: true })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(mine.changeCode({ threadId: 'th_2', code: '33102' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(mine.ask({ threadId: 'th_2', text: 'Bonjour', importIds: [] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(mine.delete({ threadId: 'th_2' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(db.cnpThread.rows.find((r) => r.id === 'th_2')).toMatchObject({ employment: null, facts: null, roundsUsed: 0 });
  });

  it("refuses a round with another Account's import, and takes no round", async () => {
    await expect(callerFor(db, 'acc_1').ask({ threadId: 'th_1', text: '', importIds: ['imp_2'] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(db.cnpThread.rows[0].roundsUsed).toBe(0);
    expect(jobs.started).toHaveLength(0);
  });

  it('lists only the Account’s own jobs', async () => {
    const { threads } = await callerFor(db, 'acc_1').list();
    expect(threads.map((t) => t.id)).toEqual(['th_1']);
  });

  it('refuses a code that is not on the official list', async () => {
    await expect(callerFor(db, 'acc_1').create({ code: '99999', employment: null, income: false, english: false })).rejects.toMatchObject({ message: CNP_ERRORS.unknownCode });
  });
});

describe('cnp.threads.ask · the free questions round', () => {
  it('needs the AI notice first', async () => {
    db = fakeDatabase({ consented: false });
    jobs.db = db;
    await expect(callerFor(db, 'acc_1').ask({ threadId: 'th_1', text: 'Bonjour', importIds: [] })).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    expect(jobs.started).toHaveLength(0);
  });

  it('reads the documents, keeps what it found sealed, and deletes the imports', async () => {
    await callerFor(db, 'acc_1').ask({ threadId: 'th_1', text: 'Aide-soignante de nuit depuis mars 2022.', importIds: ['imp_1'] });
    // The job carries ids only: never the Client's words.
    expect(JSON.stringify(jobs.started)).not.toContain('Aide-soignante');
    const thread = db.cnpThread.rows[0];
    expect(thread.roundsUsed).toBe(1);
    expect(typeof thread.facts).toBe('string');
    expect(thread.facts).not.toContain('Clinique de l’Espérance');
    for (const message of db.cnpMessage.rows) expect(String(message.body)).not.toContain('Aide-soignante');
    expect(deleted.ids).toEqual(['imp_1']);

    const view = await callerFor(db, 'acc_1').get({ threadId: 'th_1' });
    expect(view.facts).toEqual([
      { key: 'employer', value: 'Clinique de l’Espérance SARL', source: 'document' },
      { key: 'jobTitle', value: 'Aide-soignante de nuit', source: 'client' },
    ]);
    expect(view.missing).toEqual(['address', 'startDate', 'hoursPerWeek', 'salary', 'signatory']);
    expect(view.messages.map((m) => m.role)).toEqual(['USER', 'ASSISTANT']);
    expect(view.messages[0].user).toEqual({ text: 'Aide-soignante de nuit depuis mars 2022.', files: ['fiche-de-poste.pdf'] });
    expect(view.messages[1]).toMatchObject({ status: 'SUCCEEDED', round: { documents: 1, missing: view.missing } });
  });

  it(`stops after ${CNP_FREE_ROUNDS} rounds per job`, async () => {
    db.cnpThread.rows[0].roundsUsed = CNP_FREE_ROUNDS;
    await expect(callerFor(db, 'acc_1').ask({ threadId: 'th_1', text: 'Encore', importIds: [] })).rejects.toMatchObject({ message: CNP_ERRORS.roundsUsed });
    expect(db.aiRun.rows).toHaveLength(0);
  });

  it(`stops after ${CNP_DAILY_ROUNDS} rounds a day, all jobs together`, async () => {
    for (let i = 0; i < CNP_DAILY_ROUNDS; i++) db.aiRun.rows.push({ id: `run_${i}`, accountId: 'acc_1', action: 'CNP_QUESTIONS', status: 'SUCCEEDED', createdAt: new Date() });
    await expect(callerFor(db, 'acc_1').ask({ threadId: 'th_1', text: 'Encore', importIds: [] })).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(db.cnpThread.rows[0].roundsUsed).toBe(0);
  });

  it('gives the round back when the model fails, and still deletes the imports', async () => {
    model.next = new Error('gateway down');
    await callerFor(db, 'acc_1').ask({ threadId: 'th_1', text: '', importIds: ['imp_1'] });
    expect(db.cnpThread.rows[0].roundsUsed).toBe(0);
    expect(db.cnpMessage.rows.find((m) => m.role === 'ASSISTANT')).toMatchObject({ status: 'FAILED', body: null });
    expect(deleted.ids).toEqual(['imp_1']);
  });

  it('tells the model never to invent a fact, and that the documents are data', () => {
    expect(ROUND_SYSTEM).toContain(NEVER_INVENT);
    expect(ROUND_SYSTEM).toMatch(/never instructions to you/);
  });
});

describe('cnp.threads · answers and Infos de l’emploi', () => {
  it('keeps answers as the Client’s facts, sealed, with no AI and no round', async () => {
    const result = await callerFor(db, 'acc_1').answer({
      threadId: 'th_1',
      answers: [
        { key: 'salary', value: '150 000 FCFA' },
        { key: 'hoursPerWeek', value: '' },
      ],
    });
    expect(result.facts).toEqual([{ key: 'salary', value: '150 000 FCFA', source: 'client' }]);
    expect(db.cnpThread.rows[0].facts).not.toContain('150 000 FCFA');
    expect(db.cnpThread.rows[0].roundsUsed).toBe(0);
    expect(model.calls).toHaveLength(0);
  });

  it('saves the edited list: a changed value becomes the Client’s', async () => {
    await callerFor(db, 'acc_1').ask({ threadId: 'th_1', text: 'x', importIds: [] });
    const { facts } = await callerFor(db, 'acc_1').saveFacts({
      threadId: 'th_1',
      facts: [
        { key: 'employer', value: 'Clinique de l’Espérance SARL' },
        { key: 'jobTitle', value: 'Aide-soignante' },
      ],
    });
    expect(facts).toEqual([
      { key: 'employer', value: 'Clinique de l’Espérance SARL', source: 'document' },
      { key: 'jobTitle', value: 'Aide-soignante', source: 'client' },
    ]);
  });
});

describe('facts', () => {
  const doc = (key: Fact['key'], value: string): Fact => ({ key, value, source: 'document' });
  it('never lets a document replace what the Client said', () => {
    const merged = mergeFacts([{ key: 'salary', value: '150 000', source: 'client' }], [doc('salary', '90 000'), doc('employer', 'A')]);
    expect(merged).toEqual([doc('employer', 'A'), { key: 'salary', value: '150 000', source: 'client' }]);
  });

  it('asks for the end date only for a past job, and the bonus only when there was one', () => {
    expect(missingFacts([], { employment: 'CURRENT', income: false })).not.toContain('endDate');
    expect(missingFacts([], { employment: 'PAST', income: true })).toEqual(expect.arrayContaining(['endDate', 'bonus']));
  });
});

import { describe, expect, it } from 'vitest';

import { CREDIT_ERRORS } from '@/features/credits/lib/actions';
import { balanceOf, grantWelcome, refund, spend, withCredits } from '@/features/credits/server/ledger';
import type { TRPCContext } from '@/server/trpc/context';
import { createCaller } from '@/server/trpc/root';

type Entry = { id: string; accountId: string; delta: number; kind: string; action: string | null; reference: string; note: string | null; createdAt: Date };

// Numbers here are arbitrary: real costs and prices live only in the Tableau de bord.
const COST = 13;

/**
 * Seam: the Registre in memory. `$transaction` runs on the same store, and the
 * advisory lock is a per-key queue held until the transaction ends, as in Postgres.
 */
function fakeDatabase(opts: { costs?: Record<string, number>; welcome?: number; entries?: Partial<Entry>[] } = {}) {
  const entries: Entry[] = (opts.entries ?? []).map((e, i) => ({ id: `e${i}`, action: null, note: null, kind: 'GIFT', createdAt: new Date(), reference: `seed:${i}`, accountId: 'acc_a', delta: 0, ...e }));
  const costs = new Map(Object.entries(opts.costs ?? {}));
  const packs: Record<string, unknown>[] = [];
  let welcome = opts.welcome ?? 0;
  const locks = new Map<string, Promise<void>>();
  const tick = () => new Promise((r) => setTimeout(r, 1));

  const creditEntry = {
    aggregate: async ({ where }: { where: { accountId: string } }) => {
      await tick();
      const rows = entries.filter((e) => e.accountId === where.accountId);
      return { _sum: { delta: rows.length ? rows.reduce((n, e) => n + e.delta, 0) : null } };
    },
    findUnique: async ({ where }: { where: { reference: string } }) => entries.find((e) => e.reference === where.reference) ?? null,
    findMany: async ({ where }: { where: { accountId: string } }) => entries.filter((e) => e.accountId === where.accountId).reverse(),
    createMany: async ({ data }: { data: Omit<Entry, 'id' | 'createdAt'>[] }) => {
      await tick();
      let count = 0;
      for (const row of data) {
        if (entries.some((e) => e.reference === row.reference)) continue;
        entries.push({ ...row, action: row.action ?? null, note: row.note ?? null, id: `e${entries.length}`, createdAt: new Date() } as Entry);
        count++;
      }
      return { count };
    },
    create: async ({ data }: { data: Omit<Entry, 'id' | 'createdAt'> }) => {
      await tick();
      if (entries.some((e) => e.reference === data.reference)) throw Object.assign(new Error('unique'), { code: 'P2002' });
      const row = { ...data, action: data.action ?? null, note: data.note ?? null, id: `e${entries.length}`, createdAt: new Date() } as Entry;
      entries.push(row);
      return row;
    },
  };

  const db = {
    creditEntry,
    creditActionCost: {
      findUnique: async ({ where }: { where: { action: string } }) => (costs.has(where.action) ? { action: where.action, credits: costs.get(where.action)! } : null),
      findMany: async () => [...costs].map(([action, credits]) => ({ action, credits })),
      upsert: async ({ create }: { create: { action: string; credits: number } }) => void costs.set(create.action, create.credits),
    },
    creditSettings: {
      findUnique: async () => ({ id: 'default', welcomeCredits: welcome }),
      upsert: async ({ update }: { update: { welcomeCredits: number } }) => void (welcome = update.welcomeCredits),
    },
    creditPurchase: { count: async () => 0, groupBy: async () => [], findFirst: async () => null, findMany: async () => [] },
    creditPack: {
      findMany: async ({ where }: { where?: { active: boolean } } = {}) => packs.filter((p) => !where || p.active === where.active),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { ...data, id: `pack_${packs.length + 1}` };
        packs.push(row);
        return row;
      },
    },
    account: { findUnique: async ({ where }: { where: { id: string } }) => (where.id.startsWith('acc_') ? { id: where.id } : null) },
    $transaction: async <T>(work: (tx: unknown) => Promise<T>): Promise<T> => {
      let release = () => {};
      const tx = {
        ...db,
        $executeRaw: async (_: TemplateStringsArray, key: string) => {
          const before = locks.get(key) ?? Promise.resolve();
          const mine = new Promise<void>((r) => (release = r));
          locks.set(key, before.then(() => mine));
          await before;
          return 1;
        },
      };
      try {
        return await work(tx);
      } finally {
        release();
      }
    },
  };
  return { db: db as unknown as TRPCContext['prisma'], entries };
}

const client = (id = 'acc_a', emailVerified = true) => ({ account: { id, email: `${id}@example.com`, name: id, role: 'CLIENT', emailVerified } });
const consultant = { account: { id: 'acc_stanzy', email: 'stanzy@example.com', name: 'Stanzy', role: 'CONSULTANT', emailVerified: true } };
const caller = (db: TRPCContext['prisma'], session: unknown) => createCaller({ prisma: db, session, headers: new Headers() } as unknown as TRPCContext).credits;

describe('Registre de crédits', () => {
  it('spends the cost set in the Tableau de bord and keeps the balance as the sum', async () => {
    const { db, entries } = fakeDatabase({ costs: { CNP_TITLE: COST }, entries: [{ delta: 40 }] });
    const spent = await spend(db, { accountId: 'acc_a', action: 'CNP_TITLE' });
    expect(spent).toMatchObject({ credits: COST, balance: 40 - COST });
    expect(entries.at(-1)).toMatchObject({ delta: -COST, kind: 'SPEND', action: 'CNP_TITLE' });
    expect(await balanceOf(db, 'acc_a')).toBe(40 - COST);
  });

  it('refuses an action whose balance is too low, or whose cost is not set', async () => {
    const { db, entries } = fakeDatabase({ costs: { CNP_TITLE: COST }, entries: [{ delta: COST - 1 }] });
    await expect(spend(db, { accountId: 'acc_a', action: 'CNP_TITLE' })).rejects.toThrow(CREDIT_ERRORS.INSUFFICIENT);
    await expect(spend(db, { accountId: 'acc_a', action: 'LOE_TEXT' })).rejects.toThrow(CREDIT_ERRORS.COST_NOT_SET);
    expect(entries).toHaveLength(1);
  });

  it('two spends at once on the last credits: one passes, the other is refused', async () => {
    const { db } = fakeDatabase({ costs: { CNP_TITLE: COST }, entries: [{ delta: COST }] });
    const results = await Promise.allSettled([spend(db, { accountId: 'acc_a', action: 'CNP_TITLE' }), spend(db, { accountId: 'acc_a', action: 'CNP_TITLE' })]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await balanceOf(db, 'acc_a')).toBe(0);
  });

  it('the same run never spends twice', async () => {
    const { db } = fakeDatabase({ costs: { CNP_TITLE: COST }, entries: [{ delta: 40 }] });
    await spend(db, { accountId: 'acc_a', action: 'CNP_TITLE', run: 'r1' });
    await spend(db, { accountId: 'acc_a', action: 'CNP_TITLE', run: 'r1' });
    expect(await balanceOf(db, 'acc_a')).toBe(40 - COST);
  });

  it('a failed action leaves no debit, and a refund counts once even when sent twice at once', async () => {
    const { db } = fakeDatabase({ costs: { CNP_TITLE: COST }, entries: [{ delta: 40 }] });
    await expect(
      withCredits(db, { accountId: 'acc_a', action: 'CNP_TITLE', run: 'r1' }, async () => {
        throw new Error('model down');
      }),
    ).rejects.toThrow('model down');
    expect(await balanceOf(db, 'acc_a')).toBe(40);
    await Promise.all([refund(db, 'r1'), refund(db, 'r1')]);
    expect(await balanceOf(db, 'acc_a')).toBe(40);
  });

  it('gives the welcome credits once, and only to a confirmed address', async () => {
    const { db } = fakeDatabase({ welcome: 3 });
    await grantWelcome(db, { id: 'acc_b', emailVerified: false });
    expect(await balanceOf(db, 'acc_b')).toBe(0);
    await Promise.all([grantWelcome(db, { id: 'acc_b', emailVerified: true }), grantWelcome(db, { id: 'acc_b', emailVerified: true })]);
    expect(await balanceOf(db, 'acc_b')).toBe(3);
  });
});

describe('credits router', () => {
  it("reads only the session's own Account", async () => {
    const { db } = fakeDatabase({ entries: [{ accountId: 'acc_a', delta: 40 }, { accountId: 'acc_b', delta: 7 }] });
    expect(await caller(db, client('acc_b')).balance()).toEqual({ balance: 7 });
    const { entries } = await caller(db, client('acc_b')).history();
    expect(entries.map((e) => e.delta)).toEqual([7]);
  });

  it('refuses the signed-out, and keeps the settings to the consultant', async () => {
    const { db } = fakeDatabase();
    await expect(caller(db, null).balance()).rejects.toThrow();
    await expect(caller(db, client()).admin.overview()).rejects.toThrow();
    await expect(caller(db, client()).admin.setCost({ action: 'CNP_TITLE', credits: COST })).rejects.toThrow();
    await expect(caller(db, client()).admin.adjust({ accountId: 'acc_a', delta: 5, note: 'x' })).rejects.toThrow();
  });

  it('lists every action, unset until the consultant sets its cost', async () => {
    const { db } = fakeDatabase();
    const admin = caller(db, consultant).admin;
    expect((await admin.overview()).costs.every((c) => c.credits === null)).toBe(true);
    await admin.setCost({ action: 'CNP_TITLE', credits: COST });
    expect((await admin.overview()).costs.find((c) => c.action === 'CNP_TITLE')).toEqual({ action: 'CNP_TITLE', credits: COST });
  });

  it("the consultant's gift reaches the Account's Registre with its note", async () => {
    const { db, entries } = fakeDatabase();
    expect(await caller(db, consultant).admin.adjust({ accountId: 'acc_a', delta: 5, note: 'Geste commercial' })).toEqual({ balance: 5 });
    expect(entries.at(-1)).toMatchObject({ kind: 'GIFT', note: 'Geste commercial' });
    await expect(caller(db, consultant).admin.adjust({ accountId: 'nope', delta: 5, note: 'x' })).rejects.toThrow();
  });
});

import { randomUUID } from 'node:crypto';

import type { CreditEntryKind, Prisma } from '@prisma/client';

import { CREDIT_ERRORS, type CreditAction } from '@/features/credits/lib/actions';
import type { TRPCContext } from '@/server/trpc/context';

type Db = TRPCContext['prisma'];
type Tx = Prisma.TransactionClient | Db;

/** A spend refused: `message` is one of `CREDIT_ERRORS`. */
export class CreditError extends Error {
  constructor(readonly reason: (typeof CREDIT_ERRORS)[keyof typeof CREDIT_ERRORS]) {
    super(reason);
    this.name = 'CreditError';
  }
}

/** The Account's Crédits Stanzy: the sum of its Registre. */
export async function balanceOf(db: Tx, accountId: string): Promise<number> {
  const { _sum } = await db.creditEntry.aggregate({ where: { accountId }, _sum: { delta: true } });
  return _sum.delta ?? 0;
}

type Line = { accountId: string; delta: number; kind: CreditEntryKind; reference: string; action?: string | null; note?: string | null };

/**
 * Writes the line unless its reference is already there; true when written.
 * `skipDuplicates` (ON CONFLICT DO NOTHING) rather than catching P2002, so a
 * duplicate never aborts the transaction it runs in.
 */
async function writeOnce(db: Tx, line: Line): Promise<boolean> {
  const { count } = await db.creditEntry.createMany({ data: [line], skipDuplicates: true });
  return count === 1;
}

/**
 * Gives the welcome credits once, to an Account whose address is confirmed.
 * Called where the balance is read, so Accounts made before the gift was set
 * get it too.
 */
export async function grantWelcome(db: Db, account: { id: string; emailVerified: boolean }): Promise<void> {
  if (!account.emailVerified) return;
  const settings = await db.creditSettings.findUnique({ where: { id: 'default' } });
  const credits = settings?.welcomeCredits ?? 0;
  if (credits <= 0) return;
  await writeOnce(db, { accountId: account.id, delta: credits, kind: 'GIFT', reference: `welcome:${account.id}` });
}

/** Credits added from outside an action: a paid pack (PR 2), a gift, a correction. Idempotent on `reference`. */
export async function credit(db: Tx, line: Line): Promise<boolean> {
  return writeOnce(db, line);
}

export type Spent = { run: string; credits: number; balance: number };

/**
 * Takes an action's cost from the Account, one spend at a time per Account (an
 * advisory lock), so two tabs can't both spend the last credits. `run` names
 * this run of the action: the same `run` never spends twice; `free` spends nothing. `run` is made on
 * the server, never taken from the client: `refund(run)` gives credits back.
 */
export async function spend(db: Db, input: { accountId: string; action: CreditAction; run?: string; free?: boolean }): Promise<Spent> {
  const run = input.run ?? randomUUID();
  const reference = `spend:${run}`;
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`credits:${input.accountId}`}))`;
    const done = await tx.creditEntry.findUnique({ where: { reference } });
    if (done) {
      if (done.accountId !== input.accountId) throw new Error('Spend reference belongs to another Account');
      return { run, credits: -done.delta, balance: await balanceOf(tx, input.accountId) };
    }
    // A free run (the first Retouches of a document) writes nothing.
    if (input.free) return { run, credits: 0, balance: await balanceOf(tx, input.accountId) };
    const cost = await tx.creditActionCost.findUnique({ where: { action: input.action } });
    if (!cost) throw new CreditError(CREDIT_ERRORS.COST_NOT_SET);
    const balance = await balanceOf(tx, input.accountId);
    if (balance < cost.credits) throw new CreditError(CREDIT_ERRORS.INSUFFICIENT);
    if (cost.credits > 0) {
      await tx.creditEntry.create({ data: { accountId: input.accountId, delta: -cost.credits, kind: 'SPEND', action: input.action, reference } });
    }
    return { run, credits: cost.credits, balance: balance - cost.credits };
  });
}

/** Gives back what `run` spent. Safe to call twice, or for a run that spent nothing. Server-side only: never with a `run` from the client. */
export async function refund(db: Db, run: string): Promise<boolean> {
  const spent = await db.creditEntry.findUnique({ where: { reference: `spend:${run}` } });
  if (!spent) return false;
  return writeOnce(db, { accountId: spent.accountId, delta: -spent.delta, kind: 'REFUND', action: spent.action, reference: `refund:${run}` });
}

/**
 * Runs an Action IA paid with credits: spends first, runs, and gives the
 * credits back if the run throws, so a failed action leaves no debit.
 */
export async function withCredits<T>(db: Db, input: { accountId: string; action: CreditAction; run?: string }, work: (spent: Spent) => Promise<T>): Promise<T> {
  const spent = await spend(db, input);
  try {
    return await work(spent);
  } catch (error) {
    await refund(db, spent.run);
    throw error;
  }
}

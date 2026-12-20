import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetNetworks } from '@/features/consultation/server/consultation-payments';
import type { SasPay, SasPayVerdict } from '@/features/consultation/server/saspay';
import { settlePurchase } from '@/features/credits/server/credit-payments';
import type { TRPCContext } from '@/server/trpc/context';
import { createCaller } from '@/server/trpc/root';

vi.mock('@/server/bot-check', () => ({ isBotRequest: vi.fn(async () => false) }));

/** Seam: SasPay itself. */
const gateway = vi.hoisted(() => ({
  verdict: { status: 'PENDING', currency: null, fee: null, charged: null, netAmount: null } as SasPayVerdict,
  client: null as unknown,
}));
vi.mock('@/features/consultation/server/saspay', async (original) => ({
  ...(await original<typeof import('@/features/consultation/server/saspay')>()),
  saspay: () => gateway.client,
}));

// Numbers here are arbitrary: real prices and pack sizes live only in the Tableau de bord.
const PACK = { id: 'pack_a', credits: 17, price: 4321, active: true, position: 0 };

const network = {
  country: 'CM',
  countryName: 'Cameroun',
  currency: 'XAF',
  code: 'mtn_cm',
  name: 'MTN Mobile Money',
  otpRequired: false,
  otpInstructions: '',
  tiers: [{ minAmount: 0, maxAmount: null, percent: 3, fixed: 0, floor: null, cap: null }],
};

function fakeSasPay() {
  return {
    networks: vi.fn(async () => [network, { ...network, country: 'XX', currency: 'USD', code: 'card', name: 'Carte bancaire' }]),
    softpay: vi.fn(async (): Promise<{ id: string; status: 'PENDING'; checkoutUrl: string | null }> => ({ id: 'tx_1', status: 'PENDING', checkoutUrl: null })),
    verify: vi.fn(async () => gateway.verdict),
  };
}

type Row = Record<string, unknown> & { id: string };

/** Enough of Prisma's `where` for these queries: equality, `in`, `not`, `gt`. */
function matches(row: Row, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([key, cond]) => {
    const value = row[key];
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      const c = cond as { in?: unknown[]; not?: unknown; gt?: Date };
      if (c.in && !c.in.includes(value)) return false;
      if ('not' in c && value === c.not) return false;
      if (c.gt && !((value as Date) > c.gt)) return false;
      return true;
    }
    return value === cond;
  });
}

/** Seam: the packs, purchases, Codes promo and Registre in memory; buying, verifying and crediting run for real. */
function fakeDatabase({ codes = [] as Row[], packs = [PACK] as Row[] } = {}) {
  const purchases: Row[] = [];
  const entries: Row[] = [];
  let invoices = 0;
  const table = (rows: Row[]) => ({
    count: async ({ where }: { where?: Record<string, unknown> } = {}) => rows.filter((r) => matches(r, where)).length,
    findFirst: async ({ where }: { where?: Record<string, unknown> }) => rows.find((r) => matches(r, where)) ?? null,
    findMany: async ({ where }: { where?: Record<string, unknown> } = {}) => rows.filter((r) => matches(r, where)),
    findUnique: async ({ where }: { where: Record<string, unknown> }) => rows.find((r) => matches(r, where)) ?? null,
    findUniqueOrThrow: async ({ where }: { where: Record<string, unknown> }) => {
      const row = rows.find((r) => matches(r, where));
      if (!row) throw new Error('not found');
      return row;
    },
    create: async ({ data }: { data: Row }) => {
      const row = { createdAt: new Date(), checkedAt: null, transactionId: null, checkoutUrl: null, status: 'PENDING', invoiceNumber: null, fee: null, charged: null, settledCurrency: null, failureCode: null, settledAt: null, ...data };
      rows.push(row);
      return row;
    },
    update: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const row = rows.find((r) => matches(r, where))!;
      Object.assign(row, data);
      return row;
    },
    updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const hit = rows.filter((r) => matches(r, where));
      for (const row of hit) Object.assign(row, data);
      return { count: hit.length };
    },
    groupBy: async () => [],
  });
  const db = {
    creditPack: table(packs),
    creditPurchase: table(purchases),
    promoCode: table(codes),
    consultationPayment: { count: async () => 0, groupBy: async () => [] },
    invoiceCounter: { upsert: async () => ({ last: ++invoices }) },
    creditEntry: {
      createMany: async ({ data }: { data: Row[] }) => {
        let count = 0;
        for (const line of data) {
          if (entries.some((e) => e.reference === line.reference)) continue;
          entries.push({ ...line, id: `e${entries.length}` });
          count++;
        }
        return { count };
      },
      aggregate: async ({ where }: { where: { accountId: string } }) => ({
        _sum: { delta: entries.filter((e) => e.accountId === where.accountId).reduce((n, e) => n + (e.delta as number), 0) },
      }),
    },
    $executeRaw: async () => 0,
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return { db: db as unknown as TRPCContext['prisma'], purchases, entries };
}

const ACCOUNT = { id: 'acc_1', name: 'Aminata Diallo', email: 'aminata@example.com', emailVerified: true, role: 'MEMBER' };
const callerFor = (db: TRPCContext['prisma'], account = ACCOUNT) =>
  createCaller({ prisma: db, session: { account }, headers: new Headers() } as unknown as TRPCContext).credits;

const mtn = { kind: 'network' as const, country: 'CM', network: 'mtn_cm', phone: '6 77 12 34 50' };
const paid: SasPayVerdict = { status: 'SUCCESS', currency: 'XAF', fee: '130.00', charged: '4451.00', netAmount: '4321.00' };

let client: ReturnType<typeof fakeSasPay>;
beforeEach(() => {
  vi.clearAllMocks();
  forgetNetworks();
  client = fakeSasPay();
  gateway.client = client as unknown as SasPay;
  gateway.verdict = { status: 'PENDING', currency: null, fee: null, charged: null, netAmount: null };
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('buying a Paquet de crédits', () => {
  it('writes the purchase with the pack as sold and its key before calling SasPay, with the fees on top', async () => {
    const { db, purchases } = fakeDatabase();
    const { purchaseId } = await callerFor(db).buy({ packId: PACK.id, locale: 'fr', method: mtn });

    expect(purchases).toHaveLength(1);
    expect(purchases[0]).toMatchObject({ id: purchaseId, accountId: 'acc_1', credits: PACK.credits, price: PACK.price, amount: PACK.price, phone: '+237677123450', status: 'PENDING', transactionId: 'tx_1' });
    const [input, key] = client.softpay.mock.calls[0] as unknown as [Record<string, unknown>, string];
    expect(key).toBe(purchases[0]!.idempotencyKey);
    expect(input).toMatchObject({ amount: PACK.price, currency: 'XAF', network: 'mtn_cm', metadata: { creditPurchaseId: purchaseId } });
    expect(input.returnUrl).toContain(`/fr/mon-espace/credits/achat/${purchaseId}`);
  });

  it('refuses a pack no longer sold, and nothing is sent', async () => {
    const { db } = fakeDatabase({ packs: [{ ...PACK, active: false }] });
    await expect(callerFor(db).buy({ packId: PACK.id, locale: 'fr', method: mtn })).rejects.toThrow('PACK_UNAVAILABLE');
    expect(client.softpay).not.toHaveBeenCalled();
  });

  it('keeps a refusal from SasPay as FAILED, and no credits', async () => {
    const { db, purchases, entries } = fakeDatabase();
    const { SasPayError } = await import('@/features/consultation/server/saspay');
    client.softpay.mockRejectedValueOnce(new SasPayError(422, 'no_route_available', 'refused'));
    await expect(callerFor(db).buy({ packId: PACK.id, locale: 'fr', method: mtn })).rejects.toThrow('PAYMENT_REFUSED');
    expect(purchases[0]).toMatchObject({ status: 'FAILED', failureCode: 'no_route_available' });
    expect(entries).toHaveLength(0);
  });

  it('limits how many purchases one Account starts in a short time', async () => {
    const { db } = fakeDatabase();
    for (let i = 0; i < 5; i++) await callerFor(db).buy({ packId: PACK.id, locale: 'fr', method: mtn });
    await expect(callerFor(db).buy({ packId: PACK.id, locale: 'fr', method: mtn })).rejects.toThrow('TOO_MANY_PURCHASES');
  });

  it('applies a Code promo ticked for the Paquets de crédits, and refuses one that is not', async () => {
    const live = { id: 'code_1', code: 'LANCEMENT', services: ['CREDIT_PACKS'], reductionType: 'PERCENT', reductionValue: 10, places: null, endsAt: null, oncePerAccount: true, deletedAt: null };
    const consultationOnly = { ...live, id: 'code_2', code: 'CONSULT', services: ['CONSULTATION'] };
    const { db, purchases } = fakeDatabase({ codes: [live, consultationOnly] });

    expect(await callerFor(db).applyPromo({ packId: PACK.id, code: 'lancement' })).toEqual({ code: 'LANCEMENT', discount: 432 });
    await expect(callerFor(db).applyPromo({ packId: PACK.id, code: 'CONSULT' })).rejects.toThrow('PROMO_NOT_FOR_SERVICE');

    await callerFor(db).buy({ packId: PACK.id, locale: 'fr', method: mtn, promoCode: 'LANCEMENT' });
    expect(purchases[0]).toMatchObject({ amount: PACK.price - 432, discount: 432, promoCodeId: 'code_1' });
    expect((client.softpay.mock.calls[0] as unknown as [{ amount: number }])[0].amount).toBe(PACK.price - 432);
  });
});

describe('settling a purchase', () => {
  it('credits only on SUCCESS, once, with its Facture number, however many times SasPay says so', async () => {
    const { db, purchases, entries } = fakeDatabase();
    const { purchaseId } = await callerFor(db).buy({ packId: PACK.id, locale: 'fr', method: mtn });

    expect((await callerFor(db).purchase({ purchaseId, force: true })).status).toBe('PENDING');
    expect(entries).toHaveLength(0);

    gateway.verdict = paid;
    const view = await callerFor(db).purchase({ purchaseId, force: true });
    await settlePurchase(db, purchaseId, paid);
    await settlePurchase(db, purchaseId, paid);

    expect(entries).toEqual([expect.objectContaining({ accountId: 'acc_1', delta: PACK.credits, kind: 'PURCHASE', reference: `purchase:${purchaseId}` })]);
    expect(purchases[0]).toMatchObject({ status: 'SUCCESS', invoiceNumber: expect.stringMatching(/^STZ-\d{4}-0001$/), charged: '4451.00' });
    expect(view).toMatchObject({ status: 'SUCCESS', balance: PACK.credits, invoiceUrl: `/api/credits/invoices/${purchaseId}` });
  });

  it('a FAILED payment gives nothing; a SUCCESS SasPay reports later still credits', async () => {
    const { db, purchases, entries } = fakeDatabase();
    const { purchaseId } = await callerFor(db).buy({ packId: PACK.id, locale: 'fr', method: mtn });
    await settlePurchase(db, purchaseId, { ...paid, status: 'FAILED' });
    expect(purchases[0]!.status).toBe('FAILED');
    expect(entries).toHaveLength(0);

    await settlePurchase(db, purchaseId, paid);
    expect(entries).toHaveLength(1);
  });

  it("another Account's purchase does not exist for this one", async () => {
    const { db } = fakeDatabase();
    const { purchaseId } = await callerFor(db).buy({ packId: PACK.id, locale: 'fr', method: mtn });
    await expect(callerFor(db, { ...ACCOUNT, id: 'acc_2' }).purchase({ purchaseId })).rejects.toThrow('NOT_FOUND');
  });
});

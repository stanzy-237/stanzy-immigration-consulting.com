import type { CreditPurchase } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import type { Db } from '@/features/consultation/server/booking-calendar';
import { paymentOptions } from '@/features/consultation/server/consultation-payments';
import { saspay } from '@/features/consultation/server/saspay';
import { adjustSchema, CREDIT_ACTIONS, costSetSchema, packSaveSchema, settingsSchema } from '@/features/credits/lib/actions';
import { PURCHASE_ERRORS, purchaseInputSchema, purchaseInvoicePath, purchasePromoSchema, purchaseRefSchema } from '@/features/credits/lib/purchase';
import { previewPromo, refreshPurchase, startPurchase } from '@/features/credits/server/credit-payments';
import { balanceOf, credit, grantWelcome } from '@/features/credits/server/ledger';
import { consultantProcedure, createTRPCRouter, humanOnly, protectedProcedure } from '@/server/trpc/trpc';

/** What the payment and « Crédits ajoutés » screens show of one purchase. */
async function purchaseView(prisma: Db, purchase: CreditPurchase, buyerName: string) {
  const paid = purchase.status === 'SUCCESS';
  const promo = purchase.promoCodeId ? await prisma.promoCode.findUnique({ where: { id: purchase.promoCodeId }, select: { code: true } }) : null;
  return {
    id: purchase.id,
    firstName: buyerName.trim().split(/\s+/)[0] ?? '',
    status: purchase.status,
    credits: purchase.credits,
    price: purchase.price,
    amount: purchase.amount,
    discount: purchase.discount,
    promoCode: promo?.code ?? null,
    network: purchase.network,
    networkName: purchase.networkName,
    phone: purchase.phone,
    checkoutUrl: purchase.status === 'PENDING' ? purchase.checkoutUrl : null,
    fee: purchase.fee === null ? null : Number(purchase.fee),
    charged: purchase.charged === null ? null : Number(purchase.charged),
    currency: purchase.settledCurrency ?? purchase.currency,
    failureCode: purchase.failureCode,
    settledAt: purchase.settledAt,
    createdAt: purchase.createdAt,
    invoiceNumber: purchase.invoiceNumber,
    invoiceUrl: paid && purchase.invoiceNumber ? purchaseInvoicePath(purchase.id) : null,
    balance: paid ? await balanceOf(prisma, purchase.accountId) : null,
  };
}

/** Lines shown in Mon espace's Registre. */
const HISTORY_LIMIT = 100;

/**
 * Mon espace → Crédits (#195): the signed-in Account's balance, its Registre,
 * and what can be bought and spent. Every read is the session's own Account.
 */
export const creditsRouter = createTRPCRouter({
  /** The balance, after the welcome credits if they're due. */
  balance: protectedProcedure.query(async ({ ctx }) => {
    await grantWelcome(ctx.prisma, ctx.session.account);
    return { balance: await balanceOf(ctx.prisma, ctx.session.account.id) };
  }),

  /** The Registre's latest lines, newest first. */
  history: protectedProcedure.query(async ({ ctx }) => {
    const entries = await ctx.prisma.creditEntry.findMany({
      where: { accountId: ctx.session.account.id },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
      select: { id: true, delta: true, kind: true, action: true, note: true, reference: true, createdAt: true },
    });
    // An Achat line shows how it was paid and its Facture.
    const purchaseIds = entries.filter((e) => e.kind === 'PURCHASE').map((e) => e.reference.slice('purchase:'.length));
    const purchases = purchaseIds.length
      ? await ctx.prisma.creditPurchase.findMany({
          where: { id: { in: purchaseIds }, accountId: ctx.session.account.id },
          select: { id: true, networkName: true, network: true, amount: true, charged: true, currency: true, settledCurrency: true, invoiceNumber: true },
        })
      : [];
    const byId = new Map(purchases.map((p) => [p.id, p]));
    return {
      entries: entries.map(({ reference, ...entry }) => {
        const p = entry.kind === 'PURCHASE' ? byId.get(reference.slice('purchase:'.length)) : undefined;
        return {
          ...entry,
          purchase: p
            ? {
                network: p.network,
                networkName: p.networkName,
                paid: p.charged === null ? p.amount : Number(p.charged),
                currency: p.settledCurrency ?? p.currency,
                invoiceUrl: p.invoiceNumber ? purchaseInvoicePath(p.id) : null,
              }
            : null,
        };
      }),
    };
  }),

  /** The packs on sale and each action's cost, shown before an action runs. */
  offer: protectedProcedure.query(async ({ ctx }) => {
    const [packs, costs, last] = await Promise.all([
      ctx.prisma.creditPack.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { credits: 'asc' }], select: { id: true, credits: true, price: true } }),
      ctx.prisma.creditActionCost.findMany({ select: { action: true, credits: true } }),
      // How the Account paid last, to start Recharger from it.
      ctx.prisma.creditPurchase.findFirst({
        where: { accountId: ctx.session.account.id },
        orderBy: { createdAt: 'desc' },
        select: { country: true, network: true, phone: true },
      }),
    ]);
    return { packs, costs, last };
  }),

  /**
   * Recharger's payment choices for `country`: its networks with their fee
   * bands (the fee is worked out on the chosen pack), and card. `open` is false
   * when SasPay is not set up here.
   */
  paymentOptions: protectedProcedure.input(z.object({ country: z.string().length(2) })).query(async ({ input }) => {
    const client = saspay();
    if (!client) return { open: false as const, networks: [], card: null };
    try {
      return { open: true as const, ...(await paymentOptions(client, input.country.toUpperCase(), 0)) };
    } catch (error) {
      console.error('[saspay] could not list networks', error instanceof Error ? error.message : error);
      return { open: false as const, networks: [], card: null };
    }
  }),

  /** « Appliquer » a Code promo to a pack: its reduction, or why not (« PROMO_UNKNOWN:BLACKFRIDAY »). */
  applyPromo: protectedProcedure
    .use(humanOnly)
    .input(purchasePromoSchema)
    .mutation(({ ctx, input }) => previewPromo(ctx.prisma, ctx.session.account, input.packId, input.code)),

  /** « Payer »: one SasPay payment for a pack; says whether to wait for the phone or open SasPay's page. */
  buy: protectedProcedure
    .use(humanOnly)
    .input(purchaseInputSchema)
    .mutation(({ ctx, input }) => {
      const client = saspay();
      if (!client) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: PURCHASE_ERRORS.closed });
      return startPurchase(ctx.prisma, client, ctx.session.account, input);
    }),

  /**
   * One of the Account's purchases, as its page follows it. A PENDING one is
   * checked with SasPay (at most every few seconds, or now with `force`), so
   * the page moves on without waiting for the webhook. Another Account's
   * purchase is NOT_FOUND.
   */
  purchase: protectedProcedure.input(purchaseRefSchema).query(async ({ ctx, input }) => {
    const prisma = ctx.prisma;
    const found = await prisma.creditPurchase.findFirst({ where: { id: input.purchaseId, accountId: ctx.session.account.id } });
    if (!found) throw new TRPCError({ code: 'NOT_FOUND' });
    const client = saspay();
    const purchase = client ? await refreshPurchase(prisma, client, found, input.force) : found;
    return purchaseView(prisma, purchase, ctx.session.account.name);
  }),

  /** Tableau de bord → Facturation → Crédits. */
  admin: createTRPCRouter({
    overview: consultantProcedure.query(async ({ ctx }) => {
      const [settings, packs, costs, sold] = await Promise.all([
        ctx.prisma.creditSettings.findUnique({ where: { id: 'default' } }),
        ctx.prisma.creditPack.findMany({ orderBy: [{ position: 'asc' }, { credits: 'asc' }] }),
        ctx.prisma.creditActionCost.findMany(),
        ctx.prisma.creditPurchase.groupBy({ by: ['packId'], where: { status: 'SUCCESS' }, _count: { _all: true } }),
      ]);
      const soldBy = new Map(sold.map((row) => [row.packId, row._count._all]));
      const byAction = new Map(costs.map((c) => [c.action, c.credits]));
      return {
        welcomeCredits: settings?.welcomeCredits ?? 0,
        packs: packs.map(({ id, credits, price, active, position }) => ({ id, credits, price, active, position, sold: soldBy.get(id) ?? 0 })),
        /** Every action, `null` while its cost isn't set (it can't run). */
        costs: CREDIT_ACTIONS.map((action) => ({ action, credits: byAction.get(action) ?? null })),
      };
    }),

    setCost: consultantProcedure.input(costSetSchema).mutation(async ({ ctx, input }) => {
      await ctx.prisma.creditActionCost.upsert({ where: { action: input.action }, create: input, update: { credits: input.credits } });
      return { ok: true };
    }),

    /** A new pack, or a change to one. Packs are switched off, never deleted. */
    savePack: consultantProcedure.input(packSaveSchema).mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      if (!id) return ctx.prisma.creditPack.create({ data, select: { id: true } });
      const { count } = await ctx.prisma.creditPack.updateMany({ where: { id }, data });
      if (count === 0) throw new TRPCError({ code: 'NOT_FOUND' });
      return { id };
    }),

    saveSettings: consultantProcedure.input(settingsSchema).mutation(async ({ ctx, input }) => {
      await ctx.prisma.creditSettings.upsert({ where: { id: 'default' }, create: { id: 'default', ...input }, update: input });
      return { ok: true };
    }),

    /** A gift (positive) or a correction (negative) on one Account, with its note. */
    adjust: consultantProcedure.input(adjustSchema).mutation(async ({ ctx, input }) => {
      const account = await ctx.prisma.account.findUnique({ where: { id: input.accountId }, select: { id: true } });
      if (!account) throw new TRPCError({ code: 'NOT_FOUND' });
      await credit(ctx.prisma, {
        accountId: account.id,
        delta: input.delta,
        kind: input.delta > 0 ? 'GIFT' : 'ADJUSTMENT',
        note: input.note,
        reference: `adjust:${crypto.randomUUID()}`,
      });
      return { balance: await balanceOf(ctx.prisma, account.id) };
    }),
  }),
});

import { TRPCError } from '@trpc/server';

import { adjustSchema, CREDIT_ACTIONS, costSetSchema, packSaveSchema, settingsSchema } from '@/features/credits/lib/actions';
import { balanceOf, credit, grantWelcome } from '@/features/credits/server/ledger';
import { consultantProcedure, createTRPCRouter, protectedProcedure } from '@/server/trpc/trpc';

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
      select: { id: true, delta: true, kind: true, action: true, note: true, createdAt: true },
    });
    return { entries };
  }),

  /** The packs on sale and each action's cost, shown before an action runs. */
  offer: protectedProcedure.query(async ({ ctx }) => {
    const [packs, costs] = await Promise.all([
      ctx.prisma.creditPack.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { credits: 'asc' }], select: { id: true, credits: true, price: true } }),
      ctx.prisma.creditActionCost.findMany({ select: { action: true, credits: true } }),
    ]);
    return { packs, costs };
  }),

  /** Tableau de bord → Facturation → Crédits. */
  admin: createTRPCRouter({
    overview: consultantProcedure.query(async ({ ctx }) => {
      const [settings, packs, costs] = await Promise.all([
        ctx.prisma.creditSettings.findUnique({ where: { id: 'default' } }),
        ctx.prisma.creditPack.findMany({ orderBy: [{ position: 'asc' }, { credits: 'asc' }] }),
        ctx.prisma.creditActionCost.findMany(),
      ]);
      const byAction = new Map(costs.map((c) => [c.action, c.credits]));
      return {
        welcomeCredits: settings?.welcomeCredits ?? 0,
        packs: packs.map(({ id, credits, price, active, position }) => ({ id, credits, price, active, position })),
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

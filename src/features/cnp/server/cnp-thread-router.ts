import { TRPCError } from '@trpc/server';
import { start } from 'workflow/api';

import { answerInput, askInput, changeCodeInput, createThreadInput, saveFactsInput, threadOptionsInput, threadRefInput } from '@/features/cnp/lib/cnp-thread';
import { cnpRoundWorkflow } from '@/features/cnp/server/cnp-round-workflow';
import { answer, createThread, knownCode, listThreads, ownThread, saveFacts, startRound, threadView } from '@/features/cnp/server/cnp-threads';
import { createTRPCRouter, humanOnly, protectedProcedure } from '@/server/trpc/trpc';

/**
 * The Fil CNP (#197, Rédiger part 2): the signed-in Account's jobs, each
 * resolved through `ownThread` (the session's Account, never input).
 */
export const cnpThreadRouter = createTRPCRouter({
  list: protectedProcedure.query(async ({ ctx }) => ({ threads: await listThreads(ctx.prisma, ctx.session.account.id) })),

  get: protectedProcedure.input(threadRefInput).query(({ ctx, input }) => threadView(ctx.prisma, ctx.session.account.id, input.threadId)),

  create: protectedProcedure.input(createThreadInput).mutation(({ ctx, input }) => createThread(ctx.prisma, ctx.session.account.id, input)),

  /** The composer's chips. */
  setOptions: protectedProcedure.input(threadOptionsInput).mutation(async ({ ctx, input }) => {
    const { threadId, ...data } = input;
    await ownThread(ctx.prisma, ctx.session.account.id, threadId);
    await ctx.prisma.cnpThread.update({ where: { id: threadId }, data });
    return { threadId };
  }),

  /** « Changer »: another code of the official list. */
  changeCode: protectedProcedure.input(changeCodeInput).mutation(async ({ ctx, input }) => {
    await ownThread(ctx.prisma, ctx.session.account.id, input.threadId);
    await knownCode(ctx.prisma, input.code);
    await ctx.prisma.cnpThread.update({ where: { id: input.threadId }, data: { code: input.code } });
    return { threadId: input.threadId };
  }),

  /** « Envoyer · gratuit »: a questions round, in the background. */
  ask: protectedProcedure
    .use(humanOnly)
    .input(askInput)
    .mutation(({ ctx, input }) => startRound(ctx.prisma, ctx.session.account.id, input, (job) => start(cnpRoundWorkflow, [job]))),

  /** « Enregistrer mes réponses »: no AI, no round. */
  answer: protectedProcedure.input(answerInput).mutation(({ ctx, input }) => answer(ctx.prisma, ctx.session.account.id, input)),

  /** « Infos de l'emploi », edited by its owner. */
  saveFacts: protectedProcedure.input(saveFactsInput).mutation(({ ctx, input }) => saveFacts(ctx.prisma, ctx.session.account.id, input)),

  delete: protectedProcedure.input(threadRefInput).mutation(async ({ ctx, input }) => {
    const { count } = await ctx.prisma.cnpThread.deleteMany({ where: { id: input.threadId, accountId: ctx.session.account.id } });
    if (count === 0) throw new TRPCError({ code: 'NOT_FOUND' });
    return { threadId: input.threadId };
  }),
});

import { start } from 'workflow/api';

import { draftLetterInput, letterRefInput } from '@/features/loe/lib/loe-letter';
import { loeDraftWorkflow } from '@/features/loe/server/loe-draft-workflow';
import { deleteLetter, letterView, listLetters, startDraft } from '@/features/loe/server/loe-letters';
import { createTRPCRouter, humanOnly, protectedProcedure } from '@/server/trpc/trpc';

/**
 * Lettre explicative (#198): the signed-in Account's letters, each resolved
 * through `ownLetter` (the session's Account, never input). The letter opens
 * in the shared editor (`ai.documents`); « Écrire moi-même » is
 * `ai.documents.create`.
 */
export const loeRouter = createTRPCRouter({
  /** Récents. */
  list: protectedProcedure.query(async ({ ctx }) => ({ letters: await listLetters(ctx.prisma, ctx.session.account.id) })),

  get: protectedProcedure.input(letterRefInput).query(({ ctx, input }) => letterView(ctx.prisma, ctx.session.account.id, input.letterId)),

  /** « Rédiger · X cr »: the letter is written in the background (`get` follows it). */
  draft: protectedProcedure
    .use(humanOnly)
    .input(draftLetterInput)
    .mutation(({ ctx, input }) => startDraft(ctx.prisma, ctx.session.account.id, input, (job) => start(loeDraftWorkflow, [job]))),

  delete: protectedProcedure.input(letterRefInput).mutation(({ ctx, input }) => deleteLetter(ctx.prisma, ctx.session.account.id, input.letterId)),
});

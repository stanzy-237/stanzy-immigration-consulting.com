import { TRPCError } from '@trpc/server';
import { start } from 'workflow/api';
import { z } from 'zod';

import { DEFAULT_SETTINGS, documentBodySchema, plainText, readBody } from '@/features/ai/lib/document-body';
import { documentRefInput, documentTitle, FREE_RETOUCHES, IMPORT_MAX_BYTES, retoucheInput, runRefInput } from '@/features/ai/lib/limits';
import { acceptImport, prepareImport } from '@/features/ai/server/ai-imports';
import { aiRunWorkflow } from '@/features/ai/server/ai-run-workflow';
import { requireConsent, startRetouche } from '@/features/ai/server/ai-runs';
import { encryptedFileInput } from '@/features/dossiers/lib/document-schema';
import { createTRPCRouter, humanOnly, protectedProcedure } from '@/server/trpc/trpc';

/** An import: a PDF, compressed in the browser under IMPORT_MAX_BYTES. */
const importInput = encryptedFileInput.extend({ contentType: z.literal('application/pdf'), size: z.number().int().min(1).max(IMPORT_MAX_BYTES) });

/**
 * Outils IA (#196, ADR 0010): the AI notice, imports, the documents the tools
 * write and the Retouche. Everything is the session's own Account.
 */
export const aiRouter = createTRPCRouter({
  /** Whether the Account agreed to the AI notice. */
  status: protectedProcedure.query(async ({ ctx }) => {
    const account = await ctx.prisma.account.findUnique({ where: { id: ctx.session.account.id }, select: { aiConsentAt: true } });
    return { consented: Boolean(account?.aiConsentAt) };
  }),

  /** « J'accepte »: files and text are read by an AI service that keeps nothing and trains on nothing. */
  consent: protectedProcedure.mutation(async ({ ctx }) => {
    await ctx.prisma.account.updateMany({ where: { id: ctx.session.account.id, aiConsentAt: null }, data: { aiConsentAt: new Date() } });
    return { consented: true };
  }),

  prepareImport: protectedProcedure.mutation(async ({ ctx }) => {
    await requireConsent(ctx.prisma, ctx.session.account.id);
    return prepareImport(ctx.session.account.id);
  }),

  /** Records an import once checked: the Account's folder, at most 20 pages. */
  addImport: protectedProcedure.input(importInput).mutation(async ({ ctx, input }) => {
    await requireConsent(ctx.prisma, ctx.session.account.id);
    return acceptImport(ctx.prisma, ctx.session.account.id, { ...input, contentType: 'application/pdf' });
  }),

  documents: createTRPCRouter({
    list: protectedProcedure.query(async ({ ctx }) => {
      const documents = await ctx.prisma.aiDocument.findMany({
        where: { accountId: ctx.session.account.id },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, title: true, action: true, retouchesUsed: true, updatedAt: true },
      });
      return { documents };
    }),

    get: protectedProcedure.input(documentRefInput).query(async ({ ctx, input }) => {
      const doc = await ctx.prisma.aiDocument.findFirst({
        where: { id: input.id, accountId: ctx.session.account.id },
        select: { id: true, title: true, action: true, content: true, body: true, retouchesUsed: true, updatedAt: true },
      });
      if (!doc) throw new TRPCError({ code: 'NOT_FOUND' });
      const { body, ...rest } = doc;
      return { ...rest, body: readBody(body, doc.content), freeRetouchesLeft: Math.max(0, FREE_RETOUCHES - doc.retouchesUsed) };
    }),

    /** A blank document, to write in the editor (« Nouveau document », free, no AI). */
    create: protectedProcedure.input(z.object({ title: documentTitle })).mutation(({ ctx, input }) => {
      const body = { version: 1 as const, settings: DEFAULT_SETTINGS, doc: { type: 'doc' as const, content: [{ type: 'paragraph' as const }] } };
      return ctx.prisma.aiDocument.create({ data: { accountId: ctx.session.account.id, action: 'MANUAL', title: input.title, content: '', body }, select: { id: true } });
    }),

    /** The editor's autosave. The plain text the AI reads is derived here, never taken from the browser. */
    save: protectedProcedure.input(z.object({ id: documentRefInput.shape.id, title: documentTitle, body: documentBodySchema })).mutation(async ({ ctx, input }) => {
      const { count } = await ctx.prisma.aiDocument.updateMany({
        where: { id: input.id, accountId: ctx.session.account.id },
        data: { title: input.title, body: input.body, content: plainText(input.body.doc) },
      });
      if (count === 0) throw new TRPCError({ code: 'NOT_FOUND' });
      return { id: input.id };
    }),

    delete: protectedProcedure.input(documentRefInput).mutation(async ({ ctx, input }) => {
      const { count } = await ctx.prisma.aiDocument.deleteMany({ where: { id: input.id, accountId: ctx.session.account.id } });
      if (count === 0) throw new TRPCError({ code: 'NOT_FOUND' });
      return { id: input.id };
    }),
  }),

  /** « Retouche » a selected passage; the run goes on in the background (`run`). */
  retouche: protectedProcedure
    .use(humanOnly)
    .input(retoucheInput)
    .mutation(({ ctx, input }) => startRetouche(ctx.prisma, ctx.session.account.id, input, (job) => start(aiRunWorkflow, [job]))),

  /** One of the Account's runs, as the editor follows it. */
  run: protectedProcedure.input(runRefInput).query(async ({ ctx, input }) => {
    const run = await ctx.prisma.aiRun.findFirst({
      where: { id: input.runId, accountId: ctx.session.account.id },
      select: { id: true, status: true, action: true, credits: true, failureCode: true, documentId: true, output: true },
    });
    if (!run) throw new TRPCError({ code: 'NOT_FOUND' });
    return run;
  }),
});

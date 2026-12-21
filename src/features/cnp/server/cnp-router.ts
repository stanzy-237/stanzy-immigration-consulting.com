import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { routing } from '@/i18n/routing';
import type { CnpElementKind, CnpLocale } from '@/features/cnp/lib/cnp-elements';
import { codePrefix, officialCnpUrl, queryWords, rankCnpHits } from '@/features/cnp/lib/cnp-search';
import { cnpThreadRouter } from '@/features/cnp/server/cnp-thread-router';
import { createTRPCRouter, publicProcedure } from '@/server/trpc/trpc';

/** Results shown for one query. */
export const SEARCH_LIMIT = 20;
// Matched titles read before ranking: enough for a common word, never the whole table.
const HITS_READ = 400;

const locale = z.enum(routing.locales);

/** One row of the result list. */
export type CnpSearchResult = { code: string; teer: number; title: string; matched: string | null };

/** A code's record, in one language. */
export type CnpRecord = {
  code: string;
  teer: number;
  title: string;
  version: string;
  /** Entrée express counts work in TEER 0 to 3 (FSW, CEC). */
  expressEntrySkilled: boolean;
  examples: string[];
  mainDuties: string[];
  employmentRequirements: string[];
  additionalInformation: string[];
  exclusions: string[];
  officialUrl: string;
};

/**
 * The free Recherche CNP (#197): the official CNP 2021 list, searched by
 * title, example title or code, with no AI. Public and read-only, except `threads`.
 */
export const cnpRouter = createTRPCRouter({
  /** The signed-in Fil CNP (Rédiger part 2), owner-scoped. */
  threads: cnpThreadRouter,

  search: publicProcedure
    .input(z.object({ query: z.string().trim().min(1).max(80), locale }))
    .query(async ({ ctx, input }): Promise<CnpSearchResult[]> => {
      const title = (group: { titleFr: string; titleEn: string }) => (input.locale === 'fr' ? group.titleFr : group.titleEn);
      const select = { code: true, teer: true, titleFr: true, titleEn: true } as const;

      const prefix = codePrefix(input.query);
      if (prefix) {
        const groups = await ctx.prisma.cnpUnitGroup.findMany({
          where: { code: { startsWith: prefix } },
          select,
          orderBy: { code: 'asc' },
          take: SEARCH_LIMIT,
        });
        return groups.map((group) => ({ code: group.code, teer: group.teer, title: title(group), matched: null }));
      }

      const words = queryWords(input.query);
      if (words.length === 0) return [];
      const hits = await ctx.prisma.cnpTerm.findMany({
        where: { AND: words.map((word) => ({ normalized: { contains: word } })) },
        select: { code: true, locale: true, kind: true, text: true, normalized: true },
        // Codes' own titles first, then illustrative examples (the enum's order), so a common word never crowds them out.
        orderBy: [{ kind: 'asc' }, { id: 'asc' }],
        take: HITS_READ,
      });
      const ranked = rankCnpHits(hits, input.query, input.locale, SEARCH_LIMIT);
      const groups = await ctx.prisma.cnpUnitGroup.findMany({
        where: { code: { in: ranked.map((hit) => hit.code) } },
        select,
      });
      const byCode = new Map(groups.map((group) => [group.code, group]));
      return ranked.flatMap((hit) => {
        const group = byCode.get(hit.code);
        return group ? [{ code: group.code, teer: group.teer, title: title(group), matched: hit.matched }] : [];
      });
    }),

  record: publicProcedure
    .input(z.object({ code: z.string().regex(/^\d{5}$/), locale }))
    .query(async ({ ctx, input }): Promise<CnpRecord> => {
      const group = await ctx.prisma.cnpUnitGroup.findUnique({
        where: { code: input.code },
        select: {
          code: true,
          teer: true,
          titleFr: true,
          titleEn: true,
          version: true,
          terms: { where: { locale: input.locale, kind: 'ILLUSTRATIVE' }, select: { text: true }, orderBy: { id: 'asc' } },
          elements: {
            where: { locale: input.locale },
            select: { kind: true, text: true },
            orderBy: [{ kind: 'asc' }, { position: 'asc' }],
          },
        },
      });
      if (!group) throw new TRPCError({ code: 'NOT_FOUND' });
      const lines = (kind: CnpElementKind) => group.elements.filter((element) => element.kind === kind).map((element) => element.text);
      return {
        code: group.code,
        teer: group.teer,
        title: input.locale === 'fr' ? group.titleFr : group.titleEn,
        version: group.version,
        expressEntrySkilled: group.teer <= 3,
        examples: group.terms.map((term) => term.text),
        mainDuties: lines('MAIN_DUTY'),
        employmentRequirements: lines('EMPLOYMENT_REQUIREMENT'),
        additionalInformation: lines('ADDITIONAL_INFORMATION'),
        exclusions: lines('EXCLUSION'),
        officialUrl: officialCnpUrl(group.code, input.locale as CnpLocale),
      };
    }),
});

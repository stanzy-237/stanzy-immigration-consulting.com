import { describe, expect, it } from 'vitest';

import { buildCnpImport, parseCnpElements } from '@/features/cnp/lib/cnp-elements';
import type { TRPCContext } from '@/server/trpc/context';
import { createCaller } from '@/server/trpc/root';

/**
 * Seam: the `cnp` tRPC router through a server-side caller, signed out. The
 * database is an in-memory stand-in holding what `scripts/import-cnp.ts`
 * writes from two small files shaped like Statistique Canada's.
 */
const header = {
  en: 'Level,Code - NOC 2021 V1.0,Class title,Element Type Label English,Element Description English',
  fr: 'Niveau,Code de la CNP v1.0,Titres de classes,Nom du type d’élément Français,Description d’élément Français',
};
const EN = `${header.en}
5,33102,"Nurse aides, orderlies and patient service associates",Illustrative example(s),nurse aide
5,33102,"Nurse aides, orderlies and patient service associates",All examples,hospital porter
5,33102,"Nurse aides, orderlies and patient service associates",Main duties,This group performs some or all of the following duties:
5,33102,"Nurse aides, orderlies and patient service associates",Main duties,Answer call signals
5,33102,"Nurse aides, orderlies and patient service associates",Exclusion(s),Licensed practical nurses (See 32101)
5,44101,"Home support workers, caregivers and related occupations",Illustrative example(s),home support worker
5,44101,"Home support workers, caregivers and related occupations",Main duties,Perform personal care
`;
const FR = `${header.fr}
5,33102,Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires,Exemple(s) illustratif(s),aide-soignant/aide-soignante
5,33102,Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires,Fonctions principales,répondre aux appels
5,44101,"Aides de maintien à domicile, aides familiaux résidants et personnel assimilé",Exemple(s) illustratif(s),aide-soignant/aide-soignante à domicile
5,44101,"Aides de maintien à domicile, aides familiaux résidants et personnel assimilé",Fonctions principales,dispenser des soins personnels
`;

type Row = Record<string, unknown>;

function fakeDb() {
  const rows = buildCnpImport({ en: parseCnpElements(EN), fr: parseCnpElements(FR) });
  const terms = rows.terms.map((term, id) => ({ id, ...term }));
  const elements = rows.elements.map((element, id) => ({ id, ...element }));
  const pick = (row: Row, select: Record<string, unknown>) =>
    Object.fromEntries(Object.keys(select).filter((key) => select[key] === true).map((key) => [key, row[key]]));
  const fieldMatches = (value: unknown, want: unknown) => {
    if (want && typeof want === 'object') {
      const where = want as { contains?: string; startsWith?: string; in?: unknown[] };
      if (where.contains !== undefined) return String(value).includes(where.contains);
      if (where.startsWith !== undefined) return String(value).startsWith(where.startsWith);
      if (where.in !== undefined) return where.in.includes(value);
    }
    return value === want;
  };
  const matches = (row: Row, where: Row = {}): boolean =>
    Object.entries(where).every(([key, want]) =>
      key === 'AND' ? (want as Row[]).every((part) => matches(row, part)) : fieldMatches(row[key], want),
    );
  type Args = { where?: Row; select: Record<string, unknown>; take?: number; orderBy?: unknown };
  const KIND_ORDER = ['TITLE', 'ILLUSTRATIVE', 'EXAMPLE'];
  return {
    cnpTerm: {
      findMany: async ({ where, select, take }: Args) =>
        terms
          .filter((t) => matches(t, where))
          .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.id - b.id)
          .slice(0, take)
          .map((t) => pick(t, select)),
    },
    cnpUnitGroup: {
      findMany: async ({ where, select, take }: Args) =>
        rows.unitGroups.filter((g) => matches(g, where)).slice(0, take).map((g) => pick(g, select)),
      findUnique: async ({ where, select }: { where: { code: string }; select: Record<string, { where: Row } | true> }) => {
        const group = rows.unitGroups.find((g) => g.code === where.code);
        if (!group) return null;
        const nested = (list: Row[], args: { where: Row }) => list.filter((r) => r.code === group.code && matches(r, args.where));
        return {
          ...pick(group, select),
          terms: nested(terms, select.terms as { where: Row }).map((t) => ({ text: t.text })),
          elements: nested(elements, select.elements as { where: Row }).map((e) => ({ kind: e.kind, text: e.text })),
        };
      },
    },
  };
}

const caller = () => createCaller({ prisma: fakeDb() as unknown as TRPCContext['prisma'], headers: new Headers(), session: null });

describe('cnp.search', () => {
  it('finds the code from a French example title, signed out, with no AI', async () => {
    const results = await caller().cnp.search({ query: 'aide-soignante', locale: 'fr' });
    expect(results[0]).toEqual({
      code: '33102',
      teer: 3,
      title: 'Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires',
      matched: 'aide-soignant/aide-soignante',
    });
    expect(results.map((r) => r.code)).toEqual(['33102', '44101']);
  });

  it('shows titles in the page’s language whatever language matched', async () => {
    const [result] = await caller().cnp.search({ query: 'hospital porter', locale: 'fr' });
    expect(result).toMatchObject({ code: '33102', title: expect.stringContaining('Aides-infirmiers'), matched: 'hospital porter' });
  });

  it('reads digits as a code', async () => {
    const results = await caller().cnp.search({ query: '441', locale: 'en' });
    expect(results).toEqual([
      { code: '44101', teer: 4, title: 'Home support workers, caregivers and related occupations', matched: null },
    ]);
  });

  it('answers nothing for punctuation alone and refuses an empty or long query', async () => {
    expect(await caller().cnp.search({ query: '--', locale: 'fr' })).toEqual([]);
    await expect(caller().cnp.search({ query: ' ', locale: 'fr' })).rejects.toThrow();
    await expect(caller().cnp.search({ query: 'x'.repeat(81), locale: 'fr' })).rejects.toThrow();
  });
});

describe('cnp.record', () => {
  it('gives the record in the visitor’s language, with Entrée express and the official link', async () => {
    const record = await caller().cnp.record({ code: '33102', locale: 'en' });
    expect(record).toEqual({
      code: '33102',
      teer: 3,
      title: 'Nurse aides, orderlies and patient service associates',
      version: 'CNP 2021 v1.0',
      expressEntrySkilled: true,
      examples: ['nurse aide'],
      mainDuties: ['This group performs some or all of the following duties:', 'Answer call signals'],
      employmentRequirements: [],
      additionalInformation: [],
      exclusions: ['Licensed practical nurses (See 32101)'],
      officialUrl: 'https://noc.esdc.gc.ca/Structure/NocProfile?code=33102&version=2021.0&GoCTemplateCulture=en-CA',
    });
  });

  it('says TEER 4 does not count as skilled work for Entrée express', async () => {
    const record = await caller().cnp.record({ code: '44101', locale: 'fr' });
    expect(record).toMatchObject({ teer: 4, expressEntrySkilled: false, mainDuties: ['dispenser des soins personnels'] });
  });

  it('answers NOT_FOUND for an unknown code and refuses a malformed one', async () => {
    await expect(caller().cnp.record({ code: '99999', locale: 'fr' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(caller().cnp.record({ code: '3310', locale: 'fr' })).rejects.toThrow();
  });
});

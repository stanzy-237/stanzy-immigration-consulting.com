import { normalizeCnpText, type CnpLocale, type CnpTermKind } from '@/features/cnp/lib/cnp-elements';

/** A title the database matched for a query. */
export type CnpTermHit = {
  code: string;
  locale: string;
  kind: CnpTermKind;
  text: string;
  normalized: string;
};

/** One result of the Recherche CNP, best first. */
export type CnpRankedHit = {
  code: string;
  /** The example title that matched, or null when the code's own title did. */
  matched: string | null;
};

/** Most words a query is split into; the rest are ignored. */
export const MAX_QUERY_WORDS = 6;

/** The words every matched title must contain, in their search form. */
export function queryWords(query: string): string[] {
  return normalizeCnpText(query).split(' ').filter(Boolean).slice(0, MAX_QUERY_WORDS);
}

/** A query of 1 to 5 digits is a code (or its start): « 331 », « 33102 ». */
export function codePrefix(query: string): string | null {
  const digits = query.replace(/\s+/g, '');
  return /^\d{1,5}$/.test(digits) ? digits : null;
}

const KIND_SCORE: Record<CnpTermKind, number> = { TITLE: 30, ILLUSTRATIVE: 20, EXAMPLE: 10 };

function score(hit: CnpTermHit, phrase: string, locale: CnpLocale): number {
  let value = KIND_SCORE[hit.kind];
  if (hit.normalized === phrase) value += 50;
  else if (hit.normalized.startsWith(phrase)) value += 20;
  else if (` ${hit.normalized} `.includes(` ${phrase} `)) value += 10;
  if (hit.locale === locale) value += 5;
  // Shorter titles are closer to what was typed.
  return value - hit.normalized.length / 100;
}

/**
 * One row per code, best match first: an exact title beats a partial one, a
 * code's own title beats its examples, the page's language breaks ties.
 */
export function rankCnpHits(hits: CnpTermHit[], query: string, locale: CnpLocale, limit: number): CnpRankedHit[] {
  const phrase = queryWords(query).join(' ');
  const best = new Map<string, { hit: CnpTermHit; score: number }>();
  for (const hit of hits) {
    const value = score(hit, phrase, locale);
    const current = best.get(hit.code);
    if (!current || value > current.score) best.set(hit.code, { hit, score: value });
  }
  return [...best.values()]
    .sort((a, b) => b.score - a.score || a.hit.code.localeCompare(b.hit.code))
    .slice(0, limit)
    .map(({ hit }) => ({ code: hit.code, matched: hit.kind === 'TITLE' ? null : hit.text }));
}

/** Statistique Canada / ESDC's own record for a code, in the visitor's language. */
export function officialCnpUrl(code: string, locale: CnpLocale): string {
  const culture = locale === 'fr' ? 'fr-CA' : 'en-CA';
  return `https://noc.esdc.gc.ca/Structure/NocProfile?code=${code}&version=2021.0&GoCTemplateCulture=${culture}`;
}

/** A page title can't pass this many characters (the layout appends « | Stanzy »). */
const TITLE_MAX = 60;

/**
 * A code page's title: « CNP 33102 · » then the code's title, cut at a word
 * (and before a « / » variant) so it fits in 60 characters.
 */
export function cnpPageTitle(code: string, title: string): string {
  const head = `CNP ${code} · `;
  const room = TITLE_MAX - head.length;
  // « Aides-infirmiers/aides-infirmières… » reads as its first form.
  const words = title.replace(/\/[^\s,]+/g, '').split(/\s+/);
  let short = '';
  for (const word of words) {
    const next = short ? `${short} ${word}` : word;
    if (next.length > room) break;
    short = next;
  }
  return head + (short || title.slice(0, room)).replace(/[\s,;:]+$/, '');
}

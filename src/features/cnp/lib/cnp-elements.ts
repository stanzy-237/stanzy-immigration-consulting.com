// Pure parsing of Statistique Canada's CNP 2021 « Éléments » CSV (#197).
// No `@/` imports: `scripts/import-cnp.ts` runs this file straight with Node.

export type CnpLocale = 'fr' | 'en';

export type CnpTermKind = 'TITLE' | 'ILLUSTRATIVE' | 'EXAMPLE';

export type CnpElementKind =
  | 'MAIN_DUTY'
  | 'EMPLOYMENT_REQUIREMENT'
  | 'ADDITIONAL_INFORMATION'
  | 'INCLUSION'
  | 'EXCLUSION';

/** One unit group as one language's file describes it. */
export type CnpUnitGroupRows = {
  code: string;
  title: string;
  terms: { kind: Exclude<CnpTermKind, 'TITLE'>; text: string }[];
  elements: { kind: CnpElementKind; text: string }[];
};

/** The classification the files come from, shown on every record. */
export const CNP_VERSION = 'CNP 2021 v1.0';

/** Where each language's file is published (Open Canada, Statistique Canada Open Licence). */
export const CNP_ELEMENTS_URL: Record<CnpLocale, string> = {
  en: 'https://www.statcan.gc.ca/en/subjects/standard/noc/2021/indexV1/noc-2021-v1.0-elements.csv',
  fr: 'https://www.statcan.gc.ca/fr/sujets/norme/cnp/2021/indexV1/cnp-2021-v1.0-elements.csv',
};

// The element type labels, as each file spells them.
const TYPES: Record<string, Exclude<CnpTermKind, 'TITLE'> | CnpElementKind> = {
  'Illustrative example(s)': 'ILLUSTRATIVE',
  'All examples': 'EXAMPLE',
  'Main duties': 'MAIN_DUTY',
  'Employment requirements': 'EMPLOYMENT_REQUIREMENT',
  'Additional information': 'ADDITIONAL_INFORMATION',
  'Inclusion(s)': 'INCLUSION',
  'Exclusion(s)': 'EXCLUSION',
  'Exemple(s) illustratif(s)': 'ILLUSTRATIVE',
  'Tous les exemples': 'EXAMPLE',
  'Fonctions principales': 'MAIN_DUTY',
  "Conditions d'accès à la profession": 'EMPLOYMENT_REQUIREMENT',
  'Renseignements supplémentaires': 'ADDITIONAL_INFORMATION',
};

const TERM_KINDS = new Set<string>(['ILLUSTRATIVE', 'EXAMPLE']);

/** RFC 4180 rows: quoted fields may hold commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < body.length; i++) {
    const char = body[i];
    if (quoted) {
      if (char === '"' && body[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && body[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/**
 * The unit groups (level 5) of one language's Éléments file, in file order.
 * Throws when the header is not the one Statistique Canada publishes, so a
 * changed file never half-imports.
 */
export function parseCnpElements(csv: string): CnpUnitGroupRows[] {
  const [header, ...rows] = parseCsv(csv);
  if (!header || header.length < 5 || !/^(Level|Niveau)$/.test(header[0].trim())) {
    throw new Error('CNP elements: unexpected header');
  }
  const groups = new Map<string, CnpUnitGroupRows>();
  for (const [level, rawCode, rawTitle, rawType, rawText] of rows) {
    if (level.trim() !== '5') continue;
    const code = rawCode.trim();
    if (!/^\d{5}$/.test(code)) throw new Error(`CNP elements: bad code « ${code} »`);
    const kind = TYPES[rawType.trim()];
    if (!kind) throw new Error(`CNP elements: unknown type « ${rawType.trim()} »`);
    const text = rawText.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    let group = groups.get(code);
    if (!group) {
      group = { code, title: rawTitle.replace(/\s+/g, ' ').trim(), terms: [], elements: [] };
      groups.set(code, group);
    }
    if (TERM_KINDS.has(kind)) {
      group.terms.push({ kind: kind as 'ILLUSTRATIVE' | 'EXAMPLE', text });
    } else {
      group.elements.push({ kind: kind as CnpElementKind, text });
    }
  }
  return [...groups.values()];
}

/** The TEER of a CNP 2021 code: its second digit. */
export function teerOf(code: string): number {
  return Number(code[1]);
}

/**
 * The form titles are searched in: lower case, no accents, every run of
 * punctuation one space. « Aide-soignant/aide-soignante » → « aide soignant aide soignante ».
 */
export function normalizeCnpText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The rows `scripts/import-cnp.ts` writes, both languages merged. */
export type CnpImport = {
  unitGroups: { code: string; teer: number; titleFr: string; titleEn: string; version: string }[];
  terms: { code: string; locale: CnpLocale; kind: CnpTermKind; text: string; normalized: string }[];
  elements: { code: string; locale: CnpLocale; kind: CnpElementKind; position: number; text: string }[];
};

/**
 * Merges the French and English files into table rows. Both must list the
 * same codes. A term repeated within a code and language (an illustrative
 * example is also in « Tous les exemples ») is kept once, as ILLUSTRATIVE.
 */
export function buildCnpImport(byLocale: Record<CnpLocale, CnpUnitGroupRows[]>): CnpImport {
  const fr = new Map(byLocale.fr.map((group) => [group.code, group]));
  const en = new Map(byLocale.en.map((group) => [group.code, group]));
  const missing = [...fr.keys()].filter((code) => !en.has(code)).concat([...en.keys()].filter((code) => !fr.has(code)));
  if (missing.length > 0) throw new Error(`CNP elements: codes in one language only: ${missing.join(', ')}`);

  const result: CnpImport = { unitGroups: [], terms: [], elements: [] };
  for (const [code, groupFr] of fr) {
    const groupEn = en.get(code)!;
    result.unitGroups.push({ code, teer: teerOf(code), titleFr: groupFr.title, titleEn: groupEn.title, version: CNP_VERSION });
    for (const [locale, group] of [['fr', groupFr], ['en', groupEn]] as const) {
      const seen = new Set<string>();
      const add = (kind: CnpTermKind, text: string) => {
        const normalized = normalizeCnpText(text);
        if (!normalized || seen.has(normalized)) return;
        seen.add(normalized);
        result.terms.push({ code, locale, kind, text, normalized });
      };
      add('TITLE', group.title);
      for (const term of group.terms.filter((t) => t.kind === 'ILLUSTRATIVE')) add('ILLUSTRATIVE', term.text);
      for (const term of group.terms.filter((t) => t.kind === 'EXAMPLE')) add('EXAMPLE', term.text);
      const positions = new Map<CnpElementKind, number>();
      for (const element of group.elements) {
        const position = positions.get(element.kind) ?? 0;
        positions.set(element.kind, position + 1);
        result.elements.push({ code, locale, kind: element.kind, position, text: element.text });
      }
    }
  }
  return result;
}

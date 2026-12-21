/**
 * What a CNP 2021 code opens in Entrée express beyond the FEER rule: the
 * category-based draws whose occupation list holds it, and the Federal Skilled
 * Trades Program (FST). Copied from IRCC, read on 21 Dec 2026:
 * - categories: « Sélection axée sur les catégories (ensembles) », page dated 2026-11-18
 *   (CNP_CATEGORIES_SOURCE);
 * - FST: « Programme des travailleurs de métiers spécialisés (fédéral) », page dated
 *   2026-11-23 (FST_SOURCE).
 * IRCC changes these lists each year: check both pages again before relying on them.
 */

export const CNP_CATEGORIES_SOURCE = {
  fr: 'https://www.canada.ca/fr/immigration-refugies-citoyennete/services/immigrer-canada/entree-express/rondes-invitations/selection-axee-ensembles.html',
  en: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/rounds-invitations/category-based-selection.html',
} as const;

export const FST_SOURCE = {
  fr: 'https://www.canada.ca/fr/immigration-refugies-citoyennete/services/immigrer-canada/entree-express/qui-presenter-demande/metiers-specialises.html',
  en: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/eligibility/skilled-trades.html',
} as const;

/** The categories whose eligibility depends on the occupation (French proficiency doesn't). */
export const CNP_CATEGORIES = {
  healthcare: [
    '31100', '31101', '31102', '31103', '31110', '31111', '31112', '31120', '31121', '31200', '31201', '31202',
    '31203', '31209', '31300', '31301', '31302', '31303', '32101', '32102', '32103', '32104', '32109', '32111',
    '32120', '32121', '32122', '32123', '32124', '32129', '32201', '33101', '33102', '33103', '41300', '41301',
    '42201',
  ],
  stem: ['20011', '21220', '21300', '21301', '21310', '21321', '21331', '22300', '22301', '22310', '63100'],
  trades: [
    '22303', '70010', '70011', '72100', '72102', '72106', '72200', '72201', '72300', '72302', '72310', '72311',
    '72320', '72400', '72401', '72402', '72422', '72501', '72999', '73100', '73110', '73112', '73113', '82021',
    '63201',
  ],
  education: ['41220', '41221', '42202', '42203', '43100'],
  transport: ['72404', '72600', '22313', '72410'],
  physicians: ['31100', '31101', '31102'],
  seniorManagers: ['00012', '00013', '00014', '00015'],
  researchers: ['41200'],
  military: ['40042', '42102', '43204'],
} as const satisfies Record<string, readonly string[]>;

export type CnpCategory = keyof typeof CNP_CATEGORIES;

/** The categories that need the experience to be in Canada. */
export const CANADIAN_EXPERIENCE_CATEGORIES: readonly CnpCategory[] = ['physicians', 'seniorManagers', 'researchers'];

/** The category-based draws a code can be invited in, in IRCC's order. */
export function cnpCategories(code: string): CnpCategory[] {
  return (Object.keys(CNP_CATEGORIES) as CnpCategory[]).filter((category: CnpCategory): boolean =>
    (CNP_CATEGORIES[category] as readonly string[]).includes(code),
  );
}

/**
 * FST: major groups 72 (but not sub-major 726), 73, 82, 83, 92 and 93 (but not
 * sub-major 932), minor group 6320 and unit group 62200.
 */
export function isFstTrade(code: string): boolean {
  if (!/^\d{5}$/.test(code)) return false;
  const major = code.slice(0, 2);
  const subMajor = code.slice(0, 3);
  if (major === '72') return subMajor !== '726';
  if (major === '93') return subMajor !== '932';
  if (['73', '82', '83', '92'].includes(major)) return true;
  return code.startsWith('6320') || code === '62200';
}

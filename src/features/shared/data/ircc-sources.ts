import type { ToolAnswersKey } from '@/features/shared/components/tool-answers';

/** An official IRCC page in each site language, with the title Canada.ca gives it. */
export type IrccSource = Record<'fr' | 'en', { title: string; url: string }>;

const EE_EN = 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry';
const EE_FR = 'https://www.canada.ca/fr/immigration-refugies-citoyennete/services/immigrer-canada/entree-express';

const FEES: IrccSource = {
  en: { title: 'Citizenship and immigration application fees', url: 'https://ircc.canada.ca/english/information/fees/fees.asp' },
  fr: { title: 'Frais de demande de citoyenneté et d’immigration', url: 'https://ircc.canada.ca/francais/information/frais/bareme.asp' },
};

/**
 * The IRCC pages each « En bref » answer rests on, checked on Canada.ca on
 * 1 December 2026 (CNP: 21 December 2026) (French addresses taken from each English page's own
 * language link). The PDF tool has none: no IRCC page found states the 4 MB
 * portal limit, so it cites nothing rather than a page that does not say it.
 */
export const IRCC_SOURCES: Record<ToolAnswersKey, ReadonlyArray<IrccSource>> = {
  cnp: [
    {
      en: { title: 'Find your National Occupational Classification (NOC)', url: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/eligibility/find-national-occupation-code.html' },
      fr: { title: 'Trouver la classification nationale des professions (CNP)', url: 'https://www.canada.ca/fr/immigration-refugies-citoyennete/services/immigrer-canada/trouver-classification-nationale-professions.html' },
    },
    {
      en: { title: 'Federal Skilled Worker Program', url: `${EE_EN}/who-can-apply/federal-skilled-workers.html` },
      fr: { title: 'Programme des travailleurs qualifiés (fédéral)', url: `${EE_FR}/qui-presenter-demande/travailleurs-qualifies-federal.html` },
    },
  ],
  crs: [{
    en: { title: 'Comprehensive Ranking System (CRS) criteria', url: `${EE_EN}/check-score/crs-criteria.html` },
    fr: { title: 'Critères du Système de classement global (SCG)', url: `${EE_FR}/verifier-note/criteries-scg.html` },
  }],
  fsw: [{
    en: { title: 'Federal Skilled Worker Program', url: `${EE_EN}/who-can-apply/federal-skilled-workers.html` },
    fr: { title: 'Programme des travailleurs qualifiés (fédéral)', url: `${EE_FR}/qui-presenter-demande/travailleurs-qualifies-federal.html` },
  }],
  nclc: [{
    en: { title: 'Language test results', url: `${EE_EN}/documents/language-requirements.html` },
    fr: { title: 'Résultats d’examen linguistique', url: `${EE_FR}/documents/examen-linguistique.html` },
  }],
  draws: [{
    en: { title: 'Rounds of invitations', url: `${EE_EN}/rounds-invitations.html` },
    fr: { title: 'Rondes d’invitations', url: `${EE_FR}/rondes-invitations.html` },
  }],
  ita: [{
    en: { title: 'Apply for permanent residence through Express Entry', url: `${EE_EN}/apply-permanent-residence.html` },
    fr: { title: 'Présenter une demande de résidence permanente au titre d’Entrée express', url: `${EE_FR}/presenter-demande-residence-permanente.html` },
  }],
  budget: [
    FEES,
    {
      en: { title: 'Proof of funds', url: `${EE_EN}/documents/proof-funds.html` },
      fr: { title: 'Preuve de fonds suffisants', url: `${EE_FR}/documents/preuve-fonds-suffisants.html` },
    },
  ],
  checklist: [{
    en: { title: 'Express Entry: documents', url: `${EE_EN}/documents.html` },
    fr: { title: 'Entrée express : les documents', url: `${EE_FR}/documents.html` },
  }],
  pdf: [],
};

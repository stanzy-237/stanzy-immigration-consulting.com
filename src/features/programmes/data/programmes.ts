import type { IrccSource } from '@/features/shared/data/ircc-sources';

/** The two community Programmes with their own page under `/programmes`. */
export type CommunityProgramme = 'rural' | 'francophone';

const EN = 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/rural-franco-pilots';
const FR = 'https://www.canada.ca/fr/immigration-refugies-citoyennete/services/immigrer-canada/pilotes-rurale-franco';

/** A participating community as IRCC lists it, with its province's abbreviation. */
export type Community = { name: string; province: string };

/**
 * The participating communities, word for word from IRCC's page « Immigrer dans
 * une communauté rurale ou francophone » (page details 2026-11-09), read on
 * 20 December 2026. Place names stay as IRCC writes them in English; the French
 * page gives the same list.
 */
export const COMMUNITIES: Record<CommunityProgramme, ReadonlyArray<Community>> = {
  rural: [
    { name: 'Pictou County', province: 'NS' },
    { name: 'North Bay and Area', province: 'ON' },
    { name: 'Sudbury', province: 'ON' },
    { name: 'Timmins', province: 'ON' },
    { name: 'Sault Ste. Marie', province: 'ON' },
    { name: 'Thunder Bay', province: 'ON' },
    { name: 'Steinbach', province: 'MB' },
    { name: 'Altona/Rhineland', province: 'MB' },
    { name: 'Brandon', province: 'MB' },
    { name: 'Moose Jaw', province: 'SK' },
    { name: 'Claresholm', province: 'AB' },
    { name: 'West Kootenay', province: 'BC' },
    { name: 'North Okanagan Shuswap', province: 'BC' },
    { name: 'Peace Liard', province: 'BC' },
  ],
  francophone: [
    { name: 'Acadian Peninsula', province: 'NB' },
    { name: 'Sudbury', province: 'ON' },
    { name: 'Timmins', province: 'ON' },
    { name: 'Superior East Region', province: 'ON' },
    { name: 'St. Pierre Jolys', province: 'MB' },
    { name: 'Kelowna', province: 'BC' },
  ],
};

/** The IRCC page that lists every participating community. */
export const COMMUNITIES_SOURCE: IrccSource = {
  en: { title: 'Immigrate to a rural or Francophone community', url: `${EN}.html` },
  fr: { title: 'Immigrer dans une communauté rurale ou francophone', url: `${FR}.html` },
};

/**
 * The pages each Programme page rests on, read on Canada.ca on 20 December
 * 2026; each French address comes from its English page's own language link.
 */
export const PROGRAMME_SOURCES: Record<CommunityProgramme, ReadonlyArray<IrccSource>> = {
  rural: [
    {
      en: { title: 'Rural Community Immigration Program: Who can apply', url: `${EN}/rural-immigration-program/eligibility.html` },
      fr: { title: 'Programme d’immigration dans les communautés rurales : Qui peut présenter une demande', url: `${FR}/programme-immigration-rurale/admissibilite.html` },
    },
    {
      en: { title: 'Rural Community Immigration Pilot: Who can apply', url: `${EN}/rural-immigration/eligibility.html` },
      fr: { title: 'Programme pilote d’immigration dans les communautés rurales : Qui peut présenter une demande', url: `${FR}/immigration-rurale/admissibilite.html` },
    },
    COMMUNITIES_SOURCE,
  ],
  francophone: [
    {
      en: { title: 'Francophone Community Immigration Pilot: Who can apply', url: `${EN}/franco-immigration/eligibility.html` },
      fr: { title: 'Programme pilote d’immigration dans les communautés francophones : Qui peut présenter une demande', url: `${FR}/immigration-franco/admissibilite.html` },
    },
    {
      en: { title: 'Francophone Community Immigration Pilot: Get your language assessed', url: `${EN}/franco-immigration/eligibility/language-test.html` },
      fr: { title: 'Programme pilote d’immigration dans les communautés francophones : Faites évaluer vos compétences linguistiques', url: `${FR}/immigration-franco/admissibilite/evaluation-linguistique.html` },
    },
    COMMUNITIES_SOURCE,
  ],
};

/** How many conditions each Programme page lists (`Programmes.<programme>.condition1…n`). */
export const CONDITION_COUNT: Record<CommunityProgramme, number> = { rural: 6, francophone: 5 };

/** Each Programme's address. */
export const PROGRAMME_PATHS: Record<CommunityProgramme, string> = {
  rural: '/programmes/communautes-rurales',
  francophone: '/programmes/communautes-francophones',
};

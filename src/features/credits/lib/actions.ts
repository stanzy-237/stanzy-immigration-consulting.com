import { z } from 'zod';

/**
 * The Actions IA that cost Crédits Stanzy (GLOSSARY: Action IA). Names only:
 * what each costs is set in the Tableau de bord (`CreditActionCost`), never
 * here (ADR 0009). An action with no cost set can't run yet.
 */
export const CREDIT_ACTIONS = [
  /** Recherche CNP IA from a job title. */
  'CNP_TITLE',
  /** Recherche CNP IA from the tasks, with the employer researched. */
  'CNP_TASKS_COMPANY',
  /** Recherche CNP IA from an imported list of tasks. */
  'CNP_TASKS_UPLOAD',
  /** Lettre explicative from the Client's text. */
  'LOE_TEXT',
  /** Lettre explicative from the Client's documents. */
  'LOE_DOCUMENTS',
  /** CV pour une offre. */
  'CV_FOR_OFFER',
  /** Lettre de motivation. */
  'COVER_LETTER',
  /** Lettre de référence. */
  'REFERENCE_LETTER',
  /** A retouche past the free ones of a document. */
  'RETOUCH',
  /** A block of Assistant Stanzy questions past the free ones of the day. */
  'ASSISTANT_QUESTIONS',
] as const;

export type CreditAction = (typeof CREDIT_ACTIONS)[number];

/** Error messages the client reads to choose its words. */
export const CREDIT_ERRORS = {
  /** The balance is under the action's cost: « Recharger ». */
  INSUFFICIENT: 'INSUFFICIENT_CREDITS',
  /** The consultant hasn't set this action's cost yet. */
  COST_NOT_SET: 'CREDIT_COST_NOT_SET',
} as const;

/** Upper bounds that only stop typos in the Tableau de bord. */
const MAX_CREDITS = 10_000;
const MAX_PRICE = 10_000_000;

export const costSetSchema = z.object({
  action: z.enum(CREDIT_ACTIONS),
  credits: z.number().int().min(0).max(MAX_CREDITS),
});

export const packSaveSchema = z.object({
  /** Absent: a new pack. */
  id: z.string().min(1).optional(),
  credits: z.number().int().min(1).max(MAX_CREDITS),
  /** XAF. */
  price: z.number().int().min(1).max(MAX_PRICE),
  active: z.boolean(),
  position: z.number().int().min(0).max(1000),
});

export const settingsSchema = z.object({
  welcomeCredits: z.number().int().min(0).max(MAX_CREDITS),
});

/** The consultant's gift or correction on one Account (either sign, never 0). */
export const adjustSchema = z.object({
  accountId: z.string().min(1),
  delta: z
    .number()
    .int()
    .min(-MAX_CREDITS)
    .max(MAX_CREDITS)
    .refine((n) => n !== 0),
  note: z.string().trim().min(1).max(200),
});

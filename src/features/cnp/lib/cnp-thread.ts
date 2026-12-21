import { z } from 'zod';

/**
 * The Fil CNP (#197, Rédiger part 2): one job a Client describes, under a
 * pinned CNP code, before Stanzy writes its duties or its attestation. Shared
 * by the server and the browser.
 */

/** Free questions rounds per job… */
export const CNP_FREE_ROUNDS = 3;
/** …and per Account over 24 hours, all jobs together. */
export const CNP_DAILY_ROUNDS = 10;
/** Jobs one Account may keep. */
export const CNP_MAX_THREADS = 50;
/** What a message may say, and how many documents it may carry. */
export const CNP_TEXT_MAX = 4000;
export const CNP_FILES_MAX = 5;
/** One fact's value (the duties are the longest). */
export const CNP_FACT_MAX = 1000;

/** The AiRun action of a questions round (free: no credits, no ledger line). */
export const CNP_ROUND_ACTION = 'CNP_QUESTIONS';

/** What Stanzy looks for in the documents, in the order it shows them. */
export const FACT_KEYS = ['employer', 'registration', 'address', 'jobTitle', 'startDate', 'endDate', 'hoursPerWeek', 'salary', 'bonus', 'signatory', 'duties'] as const;
export type FactKey = (typeof FACT_KEYS)[number];

/** Where a fact comes from: a document Stanzy read, or the Client (typed or answered). */
export const FACT_SOURCES = ['document', 'client'] as const;

export const factSchema = z.object({ key: z.enum(FACT_KEYS), value: z.string().trim().min(1).max(CNP_FACT_MAX), source: z.enum(FACT_SOURCES) });
export type Fact = z.output<typeof factSchema>;
export const factsSchema = z.array(factSchema).max(FACT_KEYS.length);

export const EMPLOYMENTS = ['CURRENT', 'PAST'] as const;
export type Employment = (typeof EMPLOYMENTS)[number];

/** The job's options, chosen with the composer's chips. */
export type ThreadOptions = { employment: Employment | null; income: boolean };

/** The facts an attestation needs: the end date only for a past job, the bonus only when there was one. */
export function requiredFacts(options: ThreadOptions): FactKey[] {
  return FACT_KEYS.filter((key) => {
    if (key === 'registration' || key === 'duties') return false;
    if (key === 'endDate') return options.employment === 'PAST';
    if (key === 'bonus') return options.income;
    return true;
  });
}

/** What is still missing, given the facts known. */
export const missingFacts = (facts: Fact[], options: ThreadOptions): FactKey[] => {
  const known = new Set(facts.map((fact) => fact.key));
  return requiredFacts(options).filter((key) => !known.has(key));
};

/**
 * Adds facts to the known ones, one per key. What the Client said is never
 * replaced by what a document says; a newer document fact replaces an older one.
 */
export function mergeFacts(known: Fact[], incoming: Fact[]): Fact[] {
  const byKey = new Map(known.map((fact) => [fact.key, fact]));
  for (const fact of incoming) {
    const current = byKey.get(fact.key);
    if (current?.source === 'client' && fact.source === 'document') continue;
    byKey.set(fact.key, fact);
  }
  return FACT_KEYS.flatMap((key) => byKey.get(key) ?? []);
}

/** The Client's message: what they typed and the names of the documents they joined. */
export const userBodySchema = z.object({ text: z.string().max(CNP_TEXT_MAX), files: z.array(z.string().max(200)).max(CNP_FILES_MAX) });
export type UserBody = z.output<typeof userBodySchema>;

/** Stanzy's round: how many documents it read, what it found, what was still missing then. */
export const roundBodySchema = z.object({ documents: z.number().int().min(0), found: factsSchema, missing: z.array(z.enum(FACT_KEYS)) });
export type RoundBody = z.output<typeof roundBodySchema>;

const id = z.string().min(1).max(40);
export const cnpCode = z.string().regex(/^\d{5}$/);

export const threadRefInput = z.object({ threadId: id });
export const createThreadInput = z.object({ code: cnpCode, employment: z.enum(EMPLOYMENTS).nullable(), income: z.boolean(), english: z.boolean() });
export const threadOptionsInput = createThreadInput.omit({ code: true }).extend({ threadId: id });
export const changeCodeInput = z.object({ threadId: id, code: cnpCode });
/** A questions round: something typed, or at least one document. */
export const askInput = z
  .object({ threadId: id, text: z.string().trim().max(CNP_TEXT_MAX), importIds: z.array(id).max(CNP_FILES_MAX) })
  .refine((v) => v.text.length > 0 || v.importIds.length > 0, { path: ['text'], message: 'empty' });
/** Answers to what is missing: saved as the Client's facts, no AI, no round. */
export const answerInput = z.object({ threadId: id, answers: z.array(z.object({ key: z.enum(FACT_KEYS), value: z.string().trim().max(CNP_FACT_MAX) })).max(FACT_KEYS.length) });
/** « Infos de l'emploi »: the whole list, edited by its owner. */
export const saveFactsInput = z.object({ threadId: id, facts: z.array(factSchema.pick({ key: true, value: true })).max(FACT_KEYS.length) });

/** Why a round was refused, each with its own message. */
export const CNP_ERRORS = {
  roundsUsed: 'CNP_ROUNDS_USED',
  daily: 'CNP_DAILY_LIMIT',
  running: 'CNP_ROUND_RUNNING',
  unknownCode: 'CNP_UNKNOWN_CODE',
  tooManyThreads: 'CNP_TOO_MANY_THREADS',
} as const;

/** Where the Fil CNP lives in Mon espace. */
export const CNP_THREADS_PATH = '/mon-espace/outils-ia/cnp';
export const cnpThreadPath = (threadId: string): string => `${CNP_THREADS_PATH}/${threadId}`;
/** A new job under `code`, from a record's « Rédiger mes tâches ». */
export const cnpNewThreadPath = (code: string): string => `${CNP_THREADS_PATH}?code=${code}`;

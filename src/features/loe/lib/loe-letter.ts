import { z } from 'zod';

import type { CreditAction } from '@/features/credits/lib/actions';

/** The Client's situation, as typed in the composer. */
export const LOE_TEXT_MIN = 20;
export const LOE_TEXT_MAX = 4000;
/** Files one letter may join (each under the import limits). */
export const LOE_FILES_MAX = 5;
/** Letters one Account may have being written at once. */
export const LOE_RUNNING_MAX = 2;
/** Bounds on what the model returns. */
export const LOE_PARAGRAPHS_MAX = 20;
export const LOE_PARAGRAPH_MAX = 1500;
export const LOE_SUBJECT_MAX = 200;
export const LOE_NOTES_MAX = 20;
export const LOE_NOTE_MAX = 300;

export const LOE_LANGUAGES = ['fr', 'en'] as const;
export type LoeLanguage = (typeof LOE_LANGUAGES)[number];

/** What the letter costs: from documents (they are read) or from the text alone. */
export const loeAction = (files: number): Extract<CreditAction, 'LOE_TEXT' | 'LOE_DOCUMENTS'> => (files > 0 ? 'LOE_DOCUMENTS' : 'LOE_TEXT');

/** The mark a missing fact leaves in the letter, which the editor highlights. */
export const placeholder = (language: LoeLanguage, what: string): string => (language === 'en' ? `[to be completed: ${what}]` : `[à compléter : ${what}]`);

export const LOE_ERRORS = {
  /** LOE_RUNNING_MAX letters are being written already. */
  running: 'LOE_RUNNING',
} as const;

const id = z.string().min(1).max(40);

export const draftLetterInput = z.object({
  text: z.string().trim().min(LOE_TEXT_MIN).max(LOE_TEXT_MAX),
  importIds: z.array(id).max(LOE_FILES_MAX),
  language: z.enum(LOE_LANGUAGES),
});
export type DraftLetterInput = z.output<typeof draftLetterInput>;

export const letterRefInput = z.object({ letterId: id });

/** What the Client asked, kept sealed on the letter. */
export const requestSchema = z.object({ text: z.string().max(LOE_TEXT_MAX), files: z.array(z.string().max(200)).max(LOE_FILES_MAX) });
export type LoeRequest = z.output<typeof requestSchema>;
export const parseRequest = (value: unknown): LoeRequest | null => requestSchema.safeParse(value).data ?? null;

/** The notes under the letter: each fact it leaves to complete. */
export const notesSchema = z.array(z.string().max(LOE_NOTE_MAX)).max(LOE_NOTES_MAX);
export const parseNotes = (value: unknown): string[] | null => notesSchema.safeParse(value).data ?? null;

/** Where the Lettre explicative opens in Mon espace: a new letter, then one letter. */
export const LOE_NEW_PATH = '/mon-espace/outils-ia/lettre';
export const loePath = (letterId: string): string => `${LOE_NEW_PATH}/${letterId}`;
/** A new letter started again from a failed one (its text, never its files). */
export const loeRetryPath = (letterId: string): string => `${LOE_NEW_PATH}?depuis=${encodeURIComponent(letterId)}`;

import { z } from 'zod';

/** An imported file is compressed in the browser until it is under this… */
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
/** …and refused past this many pages (the model's cheaper context tier). */
export const IMPORT_MAX_PAGES = 20;
/** What an import may be: a PDF, or a photo the browser turns into one. */
export const IMPORT_TYPES = ['application/pdf'] as const;
/** Imports left behind (an action never started) are purged after this long. */
export const IMPORT_TTL_HOURS = 24;

/** Retouches that cost nothing, per document; the next ones cost `RETOUCH`. */
export const FREE_RETOUCHES = 3;

/** The longest passage one Retouche rewrites, and its instruction. */
export const RETOUCH_MAX_CHARS = 4000;
export const RETOUCH_INSTRUCTION_MAX = 300;
/** A document's text, as the editor saves it. */
export const DOCUMENT_MAX_CHARS = 40_000;

/** Why an Outil IA refused, each with its own message. */
export const AI_ERRORS = {
  /** The Account hasn't agreed yet (« Traité par un service d'IA… »). */
  consent: 'AI_CONSENT_REQUIRED',
  /** The file is over IMPORT_MAX_BYTES once compressed. */
  tooBig: 'IMPORT_TOO_BIG',
  /** The file has more than IMPORT_MAX_PAGES pages. */
  tooManyPages: 'IMPORT_TOO_MANY_PAGES',
  /** Not a PDF we can read. */
  unreadable: 'IMPORT_UNREADABLE',
  /** The passage no longer matches the document (edited meanwhile). */
  stale: 'PASSAGE_CHANGED',
} as const;

const id = z.string().min(1).max(40);

/** « Retouche »: rewrite one selected passage of a document, optionally with an instruction. */
export const retoucheInput = z
  .object({
    documentId: id,
    start: z.number().int().min(0),
    end: z.number().int().min(1),
    passage: z.string().min(1).max(RETOUCH_MAX_CHARS),
    instruction: z.string().trim().max(RETOUCH_INSTRUCTION_MAX).optional(),
  })
  .refine((v) => v.end > v.start && v.end - v.start === v.passage.length, { path: ['end'], message: 'range' })
  // Within one paragraph: the editor puts the result back in place of that selection.
  .refine((v) => !v.passage.includes('\n\n'), { path: ['passage'], message: 'one_block' });
export type RetoucheInput = z.output<typeof retoucheInput>;

/** The editor's save: its body is checked node by node (`documentBodySchema`); the server derives the plain text. */
export const documentTitle = z.string().trim().min(1).max(120);
export const documentRefInput = z.object({ id });
export const runRefInput = z.object({ runId: z.uuid() });

/** Where a document opens in Mon espace, and where it is exported. */
export const documentPath = (id: string): string => `/mon-espace/outils-ia/documents/${id}`;
export const documentExportPath = (id: string, format: 'pdf' | 'docx'): string => `/api/ai/documents/${id}/export?format=${format}`;
/** Where an Account's imports sit in the private bucket. */
export const importPrefix = (accountId: string): string => `ai-imports/${accountId}/`;

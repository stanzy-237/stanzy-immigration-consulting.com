import { z } from 'zod';

import { DOCUMENT_MAX_CHARS } from '@/features/ai/lib/limits';

/**
 * The shared editor's document (#196, Paper `Lettre explicative · 3 Éditeur`):
 * page settings and a Tiptap JSON tree limited to what the editor, the PDF and
 * the Word export know. Anything else is refused, so the exports never meet a
 * node, mark or attribute they don't draw. Text is only ever drawn as text.
 */

/** The fonts offered; the PDF draws Georgia and Times with Times, Arial with Helvetica. */
export const DOCUMENT_FONTS = ['georgia', 'times', 'arial'] as const;
export type DocumentFont = (typeof DOCUMENT_FONTS)[number];
export const FONT_LABELS: Record<DocumentFont, string> = { georgia: 'Georgia', times: 'Times New Roman', arial: 'Arial' };
export const FONT_STACKS: Record<DocumentFont, string> = {
  georgia: 'Georgia, "Times New Roman", serif',
  times: '"Times New Roman", Times, serif',
  arial: 'Arial, Helvetica, sans-serif',
};

export const DOCUMENT_SIZES = [10, 11, 12, 14] as const;
export const DOCUMENT_SPACINGS = [1, 1.15, 1.5, 2] as const;
export const TEXT_ALIGNS = ['left', 'center', 'right', 'justify'] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number];

/** A drawn or typed signature, as a PNG data URL: at most this many characters. */
export const SIGNATURE_MAX_CHARS = 200_000;
export const SIGNATURE_WIDTHS = { min: 80, max: 320, initial: 180 } as const;
/** Signatures one document may hold. */
const MAX_SIGNATURES = 2;
/** Nodes one document may hold, all kinds together. */
const MAX_NODES = 4000;

const PNG_DATA_URL = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
/** « \x89PNG\r\n\x1a\n » once base64-decoded. */
const PNG_MAGIC_B64 = 'iVBORw0KGgo';

const align = z.enum(TEXT_ALIGNS).nullish();

const markSchema = z.object({ type: z.enum(['bold', 'italic', 'underline', 'strike']) }).strict();

const textSchema = z.object({ type: z.literal('text'), text: z.string().min(1), marks: z.array(markSchema).max(4).optional() }).strict();
const hardBreakSchema = z.object({ type: z.literal('hardBreak') }).strict();
const inlineSchema = z.discriminatedUnion('type', [textSchema, hardBreakSchema]);
const inline = z.array(inlineSchema).optional();

const paragraphSchema = z.object({ type: z.literal('paragraph'), attrs: z.object({ textAlign: align }).strict().optional(), content: inline }).strict();
const headingSchema = z
  .object({ type: z.literal('heading'), attrs: z.object({ level: z.union([z.literal(1), z.literal(2)]), textAlign: align }).strict(), content: inline })
  .strict();
const listItemSchema = z.object({ type: z.literal('listItem'), content: z.array(paragraphSchema).min(1).max(20) }).strict();
const bulletListSchema = z.object({ type: z.literal('bulletList'), content: z.array(listItemSchema).min(1).max(200) }).strict();
const orderedListSchema = z
  .object({
    type: z.literal('orderedList'),
    attrs: z
      .object({ start: z.number().int().min(1).max(999).optional(), type: z.null().optional() })
      .strict()
      .optional(),
    content: z.array(listItemSchema).min(1).max(200),
  })
  .strict();
const signatureSchema = z
  .object({
    type: z.literal('signature'),
    attrs: z
      .object({
        src: z
          .string()
          .max(SIGNATURE_MAX_CHARS)
          .regex(PNG_DATA_URL)
          .refine((src) => src.slice('data:image/png;base64,'.length).startsWith(PNG_MAGIC_B64), 'png'),
        width: z.number().int().min(SIGNATURE_WIDTHS.min).max(SIGNATURE_WIDTHS.max),
        align,
      })
      .strict(),
  })
  .strict();

const blockSchema = z.discriminatedUnion('type', [paragraphSchema, headingSchema, bulletListSchema, orderedListSchema, signatureSchema]);

export const documentTreeSchema = z.object({ type: z.literal('doc'), content: z.array(blockSchema).max(1000) }).strict();

export const documentSettingsSchema = z
  .object({
    font: z.enum(DOCUMENT_FONTS),
    size: z.union(DOCUMENT_SIZES.map((n) => z.literal(n)) as [z.ZodLiteral<10>, z.ZodLiteral<11>, z.ZodLiteral<12>, z.ZodLiteral<14>]),
    spacing: z.union(DOCUMENT_SPACINGS.map((n) => z.literal(n)) as [z.ZodLiteral<1>, z.ZodLiteral<1.15>, z.ZodLiteral<1.5>, z.ZodLiteral<2>]),
  })
  .strict();

export const documentBodySchema = z
  .object({ version: z.literal(1), settings: documentSettingsSchema, doc: documentTreeSchema })
  .strict()
  .superRefine((body, ctx) => {
    let nodes = 0;
    let signatures = 0;
    const walk = (node: { type: string; content?: unknown[] }): void => {
      nodes++;
      if (node.type === 'signature') signatures++;
      for (const child of (node.content ?? []) as { type: string; content?: unknown[] }[]) walk(child);
    };
    walk(body.doc);
    if (nodes > MAX_NODES) ctx.addIssue({ code: 'custom', message: 'too_many_nodes' });
    if (signatures > MAX_SIGNATURES) ctx.addIssue({ code: 'custom', message: 'too_many_signatures' });
    if (plainText(body.doc).length > DOCUMENT_MAX_CHARS) ctx.addIssue({ code: 'custom', message: 'too_long' });
  });

export type DocumentBody = z.output<typeof documentBodySchema>;
export type DocumentTree = z.output<typeof documentTreeSchema>;
export type DocumentBlock = DocumentTree['content'][number];
export type DocumentInline = z.output<typeof inlineSchema>;
export type DocumentMark = z.output<typeof markSchema>['type'];
export type TextBlock = z.output<typeof paragraphSchema> | z.output<typeof headingSchema>;
export type DocumentSettings = z.output<typeof documentSettingsSchema>;

export const DEFAULT_SETTINGS: DocumentSettings = { font: 'georgia', size: 11, spacing: 1.15 };

/** Between two text blocks in the plain text the AI reads and a Retouche points into. */
export const BLOCK_SEPARATOR = '\n\n';

/** A text block's own text: a line break is « \n ». */
export function blockText(block: { content?: DocumentInline[] }): string {
  return (block.content ?? []).map((node) => (node.type === 'text' ? node.text : '\n')).join('');
}

/** Every paragraph and heading, in reading order (list items included); signatures have no text. */
export function textBlocks(doc: DocumentTree): TextBlock[] {
  const out: TextBlock[] = [];
  for (const block of doc.content) {
    if (block.type === 'paragraph' || block.type === 'heading') out.push(block);
    else if (block.type === 'bulletList' || block.type === 'orderedList') for (const item of block.content) out.push(...item.content);
  }
  return out;
}

/** The document as plain text: its text blocks, separated by a blank line. */
export function plainText(doc: DocumentTree): string {
  return textBlocks(doc).map(blockText).join(BLOCK_SEPARATOR);
}

/** A document still in plain text (before the editor saved it), as a body. */
export function bodyFromText(content: string): DocumentBody {
  const paragraphs = content.replace(/\r/g, '').split(/\n{2,}/);
  return {
    version: 1,
    settings: DEFAULT_SETTINGS,
    doc: {
      type: 'doc',
      content: paragraphs.map((text) => ({
        type: 'paragraph' as const,
        content: text
          .split('\n')
          .flatMap((line, i): DocumentInline[] => [...(i > 0 ? [{ type: 'hardBreak' as const }] : []), ...(line ? [{ type: 'text' as const, text: line }] : [])]),
      })),
    },
  };
}

/** A stored body, or the plain text turned into one when it's missing or no longer valid. */
export function readBody(body: unknown, content: string): DocumentBody {
  const parsed = documentBodySchema.safeParse(body);
  return parsed.success ? parsed.data : bodyFromText(content);
}

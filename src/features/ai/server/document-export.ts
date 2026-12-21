import { AlignmentType, Document, ImageRun, LevelFormat, Packer, Paragraph, TextRun, type IParagraphOptions } from 'docx';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';

import { type DocumentBody, type DocumentFont, type DocumentInline, type DocumentMark, type TextAlign } from '@/features/ai/lib/document-body';

/**
 * A document from the shared editor as PDF or Word, with its formatting
 * (fonts, sizes, spacing, alignment, bold, italic, underline, strikethrough,
 * lists) and its signatures. Text is only ever drawn as text: nothing in it is
 * read as markup. The body was checked by `documentBodySchema` on saving.
 */

/** A4 in points, 2 cm margins. */
const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 56.7;
const INK = rgb(0.07, 0.1, 0.18);
/** CSS pixels to points. */
const PX = 0.75;
/** Room for a list's bullet or number. */
const LIST_INDENT = 18;
/** Headings are this much bigger than the text. */
const HEADING_SCALE = { 1: 1.6, 2: 1.3 } as const;
/** Space after a block, as a share of the text size. */
const BLOCK_GAP = 0.75;

type Style = { bold: boolean; italic: boolean; underline: boolean; strike: boolean };
type Fonts = Record<'regular' | 'bold' | 'italic' | 'boldItalic', PDFFont>;

const PDF_FONTS: Record<DocumentFont, Record<keyof Fonts, StandardFonts>> = {
  georgia: { regular: StandardFonts.TimesRoman, bold: StandardFonts.TimesRomanBold, italic: StandardFonts.TimesRomanItalic, boldItalic: StandardFonts.TimesRomanBoldItalic },
  times: { regular: StandardFonts.TimesRoman, bold: StandardFonts.TimesRomanBold, italic: StandardFonts.TimesRomanItalic, boldItalic: StandardFonts.TimesRomanBoldItalic },
  arial: { regular: StandardFonts.Helvetica, bold: StandardFonts.HelveticaBold, italic: StandardFonts.HelveticaOblique, boldItalic: StandardFonts.HelveticaBoldOblique },
};

const DOCX_FONTS: Record<DocumentFont, string> = { georgia: 'Georgia', times: 'Times New Roman', arial: 'Arial' };

const styleOf = (marks: { type: DocumentMark }[] | undefined): Style => {
  const has = (type: DocumentMark): boolean => Boolean(marks?.some((mark) => mark.type === type));
  return { bold: has('bold'), italic: has('italic'), underline: has('underline'), strike: has('strike') };
};

const fontFor = (fonts: Fonts, style: Style): PDFFont => (style.bold && style.italic ? fonts.boldItalic : style.bold ? fonts.bold : style.italic ? fonts.italic : fonts.regular);

/** One word (or the space after it) in one style. */
type Piece = { text: string; style: Style; space: boolean };
/** A row of pieces, and whether it ends its paragraph or a line break (never justified). */
type Row = { pieces: Piece[]; last: boolean };

/** Splits a block's inline nodes into words and spaces; a line break is `null`. */
function pieces(content: DocumentInline[] | undefined, supported: Set<number>, forceBold: boolean): (Piece | null)[] {
  const out: (Piece | null)[] = [];
  for (const node of content ?? []) {
    if (node.type === 'hardBreak') {
      out.push(null);
      continue;
    }
    const style = styleOf(node.marks);
    if (forceBold) style.bold = true;
    const text = [...node.text.replace(/[ \t]/g, ' ')].filter((char) => char === ' ' || supported.has(char.codePointAt(0)!)).join('');
    for (const part of text.split(/( +)/)) if (part) out.push({ text: part.startsWith(' ') ? ' ' : part, style, space: part.startsWith(' ') });
  }
  return out;
}

function layout(parts: (Piece | null)[], fonts: Fonts, size: number, width: number): Row[] {
  const rows: Row[] = [];
  let row: Piece[] = [];
  let used = 0;
  const measure = (piece: Piece): number => fontFor(fonts, piece.style).widthOfTextAtSize(piece.text, size);
  const close = (last: boolean): void => {
    while (row.at(-1)?.space) row.pop();
    rows.push({ pieces: row, last });
    row = [];
    used = 0;
  };
  for (const piece of parts) {
    if (piece === null) {
      close(true);
      continue;
    }
    if (piece.space && row.length === 0) continue;
    let w = measure(piece);
    if (used + w <= width || piece.space) {
      row.push(piece);
      used += w;
      continue;
    }
    if (row.length) close(false);
    // A word too long for a whole row is cut.
    let rest = piece;
    while ((w = measure(rest)) > width) {
      let cut = rest.text.length - 1;
      while (cut > 1 && fontFor(fonts, rest.style).widthOfTextAtSize(rest.text.slice(0, cut), size) > width) cut--;
      rows.push({ pieces: [{ ...rest, text: rest.text.slice(0, cut) }], last: false });
      rest = { ...rest, text: rest.text.slice(cut) };
    }
    row.push(rest);
    used = w;
  }
  close(true);
  return rows;
}

/** PNG width and height, read from its header. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

const pngBytes = (src: string): Uint8Array => new Uint8Array(Buffer.from(src.slice(src.indexOf(',') + 1), 'base64'));

export async function documentPdf(doc: { title: string; body: DocumentBody }): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(doc.title);
  const { settings } = doc.body;
  const names = PDF_FONTS[settings.font];
  const fonts: Fonts = {
    regular: await pdf.embedFont(names.regular),
    bold: await pdf.embedFont(names.bold),
    italic: await pdf.embedFont(names.italic),
    boldItalic: await pdf.embedFont(names.boldItalic),
  };
  const supported = new Set(fonts.regular.getCharacterSet());
  const full = PAGE.width - 2 * MARGIN;

  let page: PDFPage = pdf.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - MARGIN;
  const room = (height: number): void => {
    if (y - height >= MARGIN) return;
    page = pdf.addPage([PAGE.width, PAGE.height]);
    y = PAGE.height - MARGIN;
  };

  const drawBlock = (content: DocumentInline[] | undefined, opts: { size: number; bold: boolean; align: TextAlign; indent: number; marker?: string }): void => {
    const width = full - opts.indent;
    const leading = opts.size * 1.2 * settings.spacing;
    const rows = layout(pieces(content, supported, opts.bold), fonts, opts.size, width);
    rows.forEach((row, index) => {
      room(leading);
      const baseline = y - opts.size;
      if (index === 0 && opts.marker) page.drawText(opts.marker, { x: MARGIN + opts.indent - LIST_INDENT, y: baseline, size: opts.size, font: fonts.regular, color: INK });
      const widths = row.pieces.map((piece) => fontFor(fonts, piece.style).widthOfTextAtSize(piece.text, opts.size));
      const used = widths.reduce((a, b) => a + b, 0);
      const spaces = row.pieces.filter((piece) => piece.space).length;
      const stretch = opts.align === 'justify' && !row.last && spaces > 0 ? (width - used) / spaces : 0;
      let x = MARGIN + opts.indent + (opts.align === 'center' ? (width - used) / 2 : opts.align === 'right' ? width - used : 0);
      row.pieces.forEach((piece, i) => {
        const w = widths[i]! + (piece.space ? stretch : 0);
        if (!piece.space) page.drawText(piece.text, { x, y: baseline, size: opts.size, font: fontFor(fonts, piece.style), color: INK });
        const line = (offset: number): void =>
          void page.drawLine({ start: { x, y: baseline + offset }, end: { x: x + w, y: baseline + offset }, thickness: opts.size / 18, color: INK });
        // A space is underlined or struck only between two marked words.
        const next = row.pieces[i + 1];
        const between = (mark: 'underline' | 'strike'): boolean => !piece.space || (Boolean(next?.style[mark]) && piece.style[mark]);
        if (piece.style.underline && between('underline')) line(-opts.size * 0.12);
        if (piece.style.strike && between('strike')) line(opts.size * 0.3);
        x += w;
      });
      y -= leading;
    });
    y -= opts.size * BLOCK_GAP;
  };

  const images = new Map<string, PDFImage>();
  for (const block of doc.body.doc.content) {
    if (block.type === 'paragraph') drawBlock(block.content, { size: settings.size, bold: false, align: block.attrs?.textAlign ?? 'left', indent: 0 });
    else if (block.type === 'heading')
      drawBlock(block.content, { size: Math.round(settings.size * HEADING_SCALE[block.attrs.level]), bold: true, align: block.attrs.textAlign ?? 'left', indent: 0 });
    else if (block.type === 'bulletList' || block.type === 'orderedList') {
      const start = block.type === 'orderedList' ? (block.attrs?.start ?? 1) : 1;
      block.content.forEach((item, n) =>
        item.content.forEach((paragraph, p) =>
          drawBlock(paragraph.content, {
            size: settings.size,
            bold: false,
            align: paragraph.attrs?.textAlign ?? 'left',
            indent: LIST_INDENT,
            ...(p === 0 ? { marker: block.type === 'bulletList' ? '•' : `${start + n}.` } : {}),
          }),
        ),
      );
    } else if (block.type === 'signature') {
      const image = images.get(block.attrs.src) ?? (await pdf.embedPng(pngBytes(block.attrs.src)));
      images.set(block.attrs.src, image);
      const width = Math.min(block.attrs.width * PX, full);
      const height = (image.height / image.width) * width;
      room(height);
      const align = block.attrs.align ?? 'left';
      const x = MARGIN + (align === 'center' ? (full - width) / 2 : align === 'right' ? full - width : 0);
      page.drawImage(image, { x, y: y - height, width, height });
      y -= height + settings.size * BLOCK_GAP;
    }
  }
  return pdf.save();
}

const DOCX_ALIGN: Record<TextAlign, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

/** The same document as Word (.docx), still editable: one Word paragraph per block. */
export async function documentDocx(doc: { title: string; body: DocumentBody }): Promise<Uint8Array> {
  const { settings } = doc.body;
  const font = DOCX_FONTS[settings.font];
  // Word sizes are half-points; line spacing is in 240ths of a line.
  const half = (pt: number): number => Math.round(pt * 2);
  const spacing = { line: Math.round(240 * settings.spacing), after: Math.round(settings.size * BLOCK_GAP * 20) };

  const runs = (content: DocumentInline[] | undefined, size: number, bold: boolean): TextRun[] =>
    (content ?? []).map((node) => {
      if (node.type === 'hardBreak') return new TextRun({ break: 1 });
      const style = styleOf(node.marks);
      return new TextRun({
        text: node.text,
        font,
        size: half(size),
        bold: bold || style.bold,
        italics: style.italic,
        strike: style.strike,
        ...(style.underline ? { underline: {} } : {}),
      });
    });

  const paragraphs: Paragraph[] = [];
  let lists = 0;
  for (const block of doc.body.doc.content) {
    if (block.type === 'paragraph')
      paragraphs.push(new Paragraph({ children: runs(block.content, settings.size, false), alignment: DOCX_ALIGN[block.attrs?.textAlign ?? 'left'], spacing }));
    else if (block.type === 'heading')
      paragraphs.push(
        new Paragraph({
          children: runs(block.content, Math.round(settings.size * HEADING_SCALE[block.attrs.level]), true),
          alignment: DOCX_ALIGN[block.attrs.textAlign ?? 'left'],
          spacing,
        }),
      );
    else if (block.type === 'bulletList' || block.type === 'orderedList') {
      const instance = lists++;
      for (const item of block.content)
        item.content.forEach((paragraph, p) => {
          const list: Partial<IParagraphOptions> =
            p > 0 ? { indent: { left: 360 } } : block.type === 'bulletList' ? { bullet: { level: 0 } } : { numbering: { reference: 'ordered', level: 0, instance } };
          paragraphs.push(
            new Paragraph({ children: runs(paragraph.content, settings.size, false), alignment: DOCX_ALIGN[paragraph.attrs?.textAlign ?? 'left'], spacing, ...list }),
          );
        });
    } else if (block.type === 'signature') {
      const data = pngBytes(block.attrs.src);
      const size = pngSize(data);
      const width = block.attrs.width;
      paragraphs.push(
        new Paragraph({
          alignment: DOCX_ALIGN[block.attrs.align ?? 'left'],
          spacing,
          children: [new ImageRun({ type: 'png', data, transformation: { width, height: Math.round((size.height / size.width) * width) } })],
        }),
      );
    }
  }

  const file = new Document({
    title: doc.title,
    numbering: {
      config: [
        {
          reference: 'ordered',
          levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }],
        },
      ],
    },
    sections: [{ children: paragraphs }],
  });
  return new Uint8Array(await Packer.toBuffer(file));
}

/** « CV — Aminata Diallo » → « CV-Aminata-Diallo »: a safe file name. */
export const exportName = (title: string): string =>
  title
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80) || 'document';

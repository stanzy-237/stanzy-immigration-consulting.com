import { Document, Packer, Paragraph, TextRun } from 'docx';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

import { wrap } from '@/features/invoices/lib/invoice-pdf';

/** A4 in points, 2 cm margins. */
const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 56.7;
const SIZE = 11;
const LEADING = 15.5;
const INK = rgb(0.07, 0.1, 0.18);

/**
 * A document as a plain, sober PDF: its text only, as the person wrote it
 * (never HTML, so nothing in it is interpreted). Paragraphs are split by
 * blank lines; characters the font can't draw are dropped.
 */
export async function documentPdf(doc: { title: string; content: string }): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(doc.title);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const width = PAGE.width - 2 * MARGIN;
  let page = pdf.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - MARGIN;
  for (const line of wrap(doc.content, font, SIZE, width)) {
    if (y < MARGIN + LEADING) {
      page = pdf.addPage([PAGE.width, PAGE.height]);
      y = PAGE.height - MARGIN;
    }
    if (line) page.drawText(line, { x: MARGIN, y: y - SIZE, size: SIZE, font, color: INK });
    y -= LEADING;
  }
  return pdf.save();
}

/** The same document as Word (.docx): one paragraph per line, so it stays editable. */
export async function documentDocx(doc: { title: string; content: string }): Promise<Uint8Array> {
  const paragraphs = doc.content
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => new Paragraph({ children: [new TextRun({ text: line, font: 'Calibri', size: 22 })] }));
  const file = new Document({ title: doc.title, sections: [{ children: paragraphs }] });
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

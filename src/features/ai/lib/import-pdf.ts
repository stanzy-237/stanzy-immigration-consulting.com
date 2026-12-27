import { IMPORT_MAX_BYTES, IMPORT_MAX_PAGES } from '@/features/ai/lib/limits';
import { readSource, rasterizePdf } from '@/features/pdf-tools/lib/browser-pdf';
import { buildPdf, compressPdf, compressToLimit } from '@/features/pdf-tools/lib/build-pdf';
import { withSource } from '@/features/pdf-tools/lib/pages';

/**
 * A file the Client joins to an Outil IA, made ready in the browser: a photo
 * becomes a one-page PDF, and a PDF over IMPORT_MAX_BYTES is compressed under
 * it. Rejects IMPORT_TOO_MANY_PAGES, IMPORT_TOO_BIG, or PDF_UNREADABLE /
 * PDF_UNSUPPORTED for a file it can't read.
 */
export async function importPdf(file: File): Promise<Uint8Array<ArrayBuffer>> {
  const source = await readSource(file, file.name, 'import');
  if (source.pageCount > IMPORT_MAX_PAGES) throw new Error('IMPORT_TOO_MANY_PAGES');
  const pdf = source.kind === 'pdf' ? new Uint8Array(source.bytes) : await buildPdf([source], withSource([], source));
  if (pdf.byteLength <= IMPORT_MAX_BYTES) return new Uint8Array(pdf);
  try {
    const { bytes } = await compressToLimit((step) => compressPdf(pdf, step, rasterizePdf), IMPORT_MAX_BYTES);
    return new Uint8Array(bytes);
  } catch {
    throw new Error('IMPORT_TOO_BIG');
  }
}

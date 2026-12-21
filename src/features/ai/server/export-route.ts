import { z } from 'zod';

import { readBody } from '@/features/ai/lib/document-body';
import { documentDocx, documentPdf, exportName } from '@/features/ai/server/document-export';
import { getCurrentSession } from '@/server/auth/session';
import { prisma } from '@/server/db/client';

const FORMATS = {
  pdf: { type: 'application/pdf', make: documentPdf },
  docx: { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', make: documentDocx },
} as const;

/**
 * GET /api/ai/documents/<id>/export?format=pdf|docx: one of the signed-in
 * Account's documents, drawn on demand. Anyone else gets 404.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const format = z.enum(['pdf', 'docx']).safeParse(new URL(request.url).searchParams.get('format'));
  if (!format.success || !/^[\w-]{1,40}$/.test(id)) return new Response(null, { status: 404 });
  const session = await getCurrentSession(request.headers);
  if (!session) return new Response(null, { status: 401 });
  const doc = await prisma.aiDocument.findFirst({ where: { id, accountId: session.account.id }, select: { title: true, content: true, body: true } });
  if (!doc) return new Response(null, { status: 404 });
  const { type, make } = FORMATS[format.data];
  const bytes = await make({ title: doc.title, body: readBody(doc.body, doc.content) });
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': type,
      'Content-Disposition': `attachment; filename="${exportName(doc.title)}.${format.data}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  });
}

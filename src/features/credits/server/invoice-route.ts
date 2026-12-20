import { z } from 'zod';

import { creditInvoice } from '@/features/credits/server/credit-invoice';
import { getCurrentSession } from '@/server/auth/session';
import { prisma } from '@/server/db/client';

/**
 * GET /api/credits/invoices/<purchaseId>: a paid Paquet de crédits' Facture
 * (PDF), for its own Account or the consultant. Anyone else gets 404, as if
 * it didn't exist.
 */
export async function GET(request: Request, { params }: { params: Promise<{ purchaseId: string }> }): Promise<Response> {
  const { purchaseId } = await params;
  if (!z.uuid().safeParse(purchaseId).success) return new Response(null, { status: 404 });
  const session = await getCurrentSession(request.headers);
  if (!session) return new Response(null, { status: 401 });
  const invoice = await creditInvoice(prisma, purchaseId);
  const consultant = session.account.role === 'CONSULTANT' && session.account.emailVerified;
  if (!invoice || (invoice.accountId !== session.account.id && !consultant)) return new Response(null, { status: 404 });
  const download = new URL(request.url).searchParams.has('download');
  return new Response(new Uint8Array(invoice.pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${invoice.number}.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  });
}

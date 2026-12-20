import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { createTranslator } from 'next-intl';

import { money } from '@/features/consultation/lib/money';
import type { Db } from '@/features/consultation/server/booking-calendar';
import { renderInvoicePdf } from '@/features/invoices/lib/invoice-pdf';
import { meetingWhen } from '@/features/meetings/lib/meeting-emails';
import { openSigningAssets } from '@/features/signatures/server/signing-assets';
import { toLocale } from '@/i18n/routing';
import en from '@/messages/en.json';
import fr from '@/messages/fr.json';

const MESSAGES = { fr, en } as const;
const LETTERHEAD = join(process.cwd(), 'src/features/invoices/assets/letterhead.pdf');
let letterhead: Promise<Buffer> | null = null;

/**
 * The Facture payée of a Paquet de crédits (#195): issued when SasPay said
 * `SUCCESS`, numbered with the other Factures, on the letterhead, stamped
 * « Payée ». One line for the pack, one for the Code promo. Null until paid.
 */
export async function creditInvoice(prisma: Db, purchaseId: string): Promise<{ number: string; accountId: string; pdf: Buffer } | null> {
  const purchase = await prisma.creditPurchase.findUnique({
    where: { id: purchaseId },
    include: { promoCode: { select: { code: true } }, account: { select: { name: true, email: true, locale: true } } },
  });
  if (!purchase || purchase.status !== 'SUCCESS' || !purchase.invoiceNumber) return null;

  const locale = toLocale(purchase.account.locale);
  const t = createTranslator({ locale, messages: MESSAGES[locale] });
  const intl = locale === 'fr' ? 'fr-FR' : 'en-CA';
  const paidOn = purchase.settledAt ?? purchase.updatedAt;
  const charged = purchase.charged === null ? null : Number(purchase.charged);
  const fee = purchase.fee === null ? null : Number(purchase.fee);
  const currency = purchase.settledCurrency ?? purchase.currency;
  const how = purchase.network === 'card' ? t('Consultation.invoice.card') : [purchase.networkName, purchase.phone].filter(Boolean).join(' · ');
  const notes = [
    t('Consultation.invoice.paid', { how, date: meetingWhen(paidOn, locale) }),
    charged !== null && fee !== null ? t('Consultation.invoice.fees', { charged: money(charged, currency, intl), fee: money(fee, currency, intl) }) : null,
    t('Credits.invoice.noRefund'),
  ]
    .filter(Boolean)
    .join('\n');

  letterhead ??= readFile(LETTERHEAD);
  const bytes = await renderInvoicePdf(await letterhead, {
    locale,
    number: purchase.invoiceNumber,
    issuedOn: paidOn,
    dueDate: null,
    currency: 'XAF',
    client: { name: purchase.account.name, email: purchase.account.email },
    service: t('Credits.invoice.service'),
    lines: [
      { description: t('Credits.invoice.line', { credits: purchase.credits }), quantity: 1, unitAmount: purchase.price },
      ...(purchase.discount > 0
        ? [{ description: t('Consultation.invoice.promo', { code: purchase.promoCode?.code ?? '' }), quantity: 1, unitAmount: -purchase.discount }]
        : []),
    ],
    notes,
    balance: null,
    stamp: 'PAID',
    consultant: await openSigningAssets(prisma),
    labels: {
      title: t('Invoices.pdf.title'),
      number: t('Invoices.pdf.number'),
      issuedOn: t('Invoices.pdf.issuedOn'),
      dueDate: t('Invoices.pdf.dueDate'),
      billedTo: t('Invoices.pdf.billedTo'),
      dossier: t('Consultation.invoice.serviceLabel'),
      description: t('Invoices.pdf.description'),
      quantity: t('Invoices.pdf.quantity'),
      unitPrice: t('Invoices.pdf.unitPrice'),
      amount: t('Invoices.pdf.amount'),
      total: t('Invoices.pdf.total'),
      notes: t('Invoices.pdf.notes'),
      servicePrice: t('Invoices.pdf.servicePrice'),
      earlier: t('Invoices.pdf.earlier'),
      remaining: t('Invoices.pdf.remaining'),
      page: (page, pages) => t('Invoices.pdf.page', { page, pages }),
      paid: t('Invoices.status.PAID'),
      cancelled: t('Invoices.status.CANCELLED'),
      company: t('Invoices.receipt.company'),
    },
  });
  return { number: purchase.invoiceNumber, accountId: purchase.accountId, pdf: Buffer.from(bytes) };
}

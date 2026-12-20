import { randomUUID } from 'node:crypto';

import type { CreditPurchase } from '@prisma/client';
import { TRPCError } from '@trpc/server';

import { CARD_NETWORK } from '@/features/consultation/lib/payment';
import { discountFor, normalizeCode, PROMO_ERRORS } from '@/features/consultation/lib/promo';
import { MINUTE } from '@/features/consultation/lib/slots';
import { BOOKING_LOCK, type Db } from '@/features/consultation/server/booking-calendar';
import { allNetworks, CHECK_EVERY_MS, FCFA, splitName } from '@/features/consultation/server/consultation-payments';
import { checkPromo } from '@/features/consultation/server/promo-codes';
import { SasPayError, type SasPay, type SasPayVerdict } from '@/features/consultation/server/saspay';
import { PURCHASE_ERRORS, PURCHASE_LIMIT, PURCHASE_WINDOW_MINUTES, purchasePath, type PurchaseInput } from '@/features/credits/lib/purchase';
import { credit } from '@/features/credits/server/ledger';
import { invoiceNumber } from '@/features/invoices/lib/invoice-status';
import { siteUrl } from '@/lib/site-url';

type Buyer = { id: string; name: string; email: string };

/**
 * The pack's price after the Code promo, checked behind BOOKING_LOCK so the
 * places of a code shared with the Consultation are never exceeded.
 */
async function promoFor(db: Db, buyer: Buyer, raw: string | undefined, price: number, paying: boolean) {
  if (!raw) return { promo: null };
  const verdict = await checkPromo(db, { code: normalizeCode(raw), accountId: buyer.id, service: 'CREDIT_PACKS', now: new Date(), paying });
  if (!verdict.ok) return { error: verdict.error, suggestion: verdict.suggestion ?? null };
  return { promo: { id: verdict.code.id, code: verdict.code.code, discount: discountFor(price, verdict.code) } };
}

/** « Appliquer » on the Recharger screen: the reduction on this pack, or why not. */
export async function previewPromo(db: Db, buyer: Buyer, packId: string, code: string) {
  const pack = await db.creditPack.findFirst({ where: { id: packId, active: true } });
  if (!pack) throw new TRPCError({ code: 'NOT_FOUND', message: PURCHASE_ERRORS.pack });
  const result = await promoFor(db, buyer, code, pack.price, false);
  if ('error' in result) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: result.suggestion ? `${result.error}:${result.suggestion}` : (result.error ?? PROMO_ERRORS.unknown) });
  }
  return { code: result.promo!.code, discount: result.promo!.discount };
}

/**
 * « Payer »: one SasPay payment for one active pack. The pack's credits and
 * price are copied on the purchase, the Code promo checked again, and the
 * row written with its `Idempotency-Key` before SasPay is called, so a
 * network retry never charges twice. Credits come only on `SUCCESS`.
 */
export async function startPurchase(prisma: Db, client: SasPay, buyer: Buyer, input: PurchaseInput) {
  const now = new Date();
  const recent = await prisma.creditPurchase.count({
    where: { accountId: buyer.id, createdAt: { gt: new Date(now.getTime() - PURCHASE_WINDOW_MINUTES * MINUTE) } },
  });
  if (recent >= PURCHASE_LIMIT) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: PURCHASE_ERRORS.tooMany });

  const pack = await prisma.creditPack.findFirst({ where: { id: input.packId, active: true } });
  if (!pack) throw new TRPCError({ code: 'NOT_FOUND', message: PURCHASE_ERRORS.pack });

  const { method } = input;
  const networks = await allNetworks(client);
  const network =
    method.kind === 'card'
      ? networks.find((n) => n.code === CARD_NETWORK)
      : networks.find((n) => n.country === method.country && n.code === method.network);
  if (!network) throw new TRPCError({ code: 'BAD_REQUEST', message: PURCHASE_ERRORS.network });
  const otp = method.kind === 'network' ? method.otp : undefined;
  if (network.otpRequired && !otp) throw new TRPCError({ code: 'BAD_REQUEST', message: PURCHASE_ERRORS.otp });
  // Prices are in FCFA; SasPay converts for any other currency.
  const currency = FCFA.has(network.currency) ? network.currency : 'XAF';
  const id = randomUUID();
  const idempotencyKey = randomUUID();

  const written = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${BOOKING_LOCK})`;
    const db = tx as unknown as Db;
    const result = await promoFor(db, buyer, input.promoCode, pack.price, true);
    if ('error' in result) return { error: result.error === PROMO_ERRORS.unknown ? PROMO_ERRORS.ended : result.error };
    const discount = result.promo?.discount ?? 0;
    await db.creditPurchase.create({
      data: {
        id,
        accountId: buyer.id,
        packId: pack.id,
        credits: pack.credits,
        price: pack.price,
        idempotencyKey,
        country: network.country,
        network: network.code,
        networkName: network.name,
        phone: method.phone,
        amount: pack.price - discount,
        discount,
        promoCodeId: result.promo?.id ?? null,
        currency,
      },
    });
    return { amount: pack.price - discount };
  });
  if ('error' in written) throw new TRPCError({ code: 'CONFLICT', message: written.error });

  try {
    const push = () =>
      client.softpay(
        {
          amount: written.amount,
          currency,
          country: network.country,
          network: network.code,
          description: 'Crédits Stanzy',
          customer: { email: buyer.email, ...splitName(buyer.name), phone: method.phone },
          otp,
          returnUrl: `${siteUrl()}/${input.locale}${purchasePath(id)}`,
          metadata: { creditPurchaseId: id },
        },
        idempotencyKey,
      );
    // A timeout proves nothing: ask again with the same key, SasPay answers the first call's result.
    const started = await push().catch((error: unknown) => {
      if (error instanceof SasPayError && error.status < 500) throw error;
      return push();
    });
    await prisma.creditPurchase.update({
      where: { id },
      data: { transactionId: started.id, checkoutUrl: started.checkoutUrl, checkedAt: now },
    });
    return { purchaseId: id, checkoutUrl: started.checkoutUrl };
  } catch (error) {
    const code = error instanceof SasPayError ? (error.code ?? `http_${error.status}`) : 'unreachable';
    await prisma.creditPurchase.update({ where: { id }, data: { status: 'FAILED', failureCode: code, settledAt: now } });
    console.error('[saspay] credit purchase not started', id, code, error instanceof Error ? error.message : error);
    throw new TRPCError({ code: 'BAD_REQUEST', message: code === 'prepayment_otp_missing' ? PURCHASE_ERRORS.otp : PURCHASE_ERRORS.refused });
  }
}

/**
 * Asks SasPay where a PENDING purchase stands and acts on it. A recent check
 * is not repeated unless `force` (« Vérifier maintenant », the webhook).
 */
export async function refreshPurchase(prisma: Db, client: SasPay, purchase: CreditPurchase, force = false): Promise<CreditPurchase> {
  if (purchase.status !== 'PENDING' || !purchase.transactionId) return purchase;
  const now = new Date();
  if (!force && purchase.checkedAt && now.getTime() - purchase.checkedAt.getTime() < CHECK_EVERY_MS) return purchase;
  try {
    await settlePurchase(prisma, purchase.id, await client.verify(purchase.transactionId));
  } catch (error) {
    // SasPay unreachable or slow: the purchase stays PENDING and is asked again later.
    console.warn('[saspay] could not check credit purchase', purchase.id, error instanceof Error ? error.message : error);
    await prisma.creditPurchase.update({ where: { id: purchase.id }, data: { checkedAt: now } });
  }
  return prisma.creditPurchase.findUniqueOrThrow({ where: { id: purchase.id } });
}

/**
 * Acts on what SasPay verified. `SUCCESS`, in one transaction: the purchase is
 * marked paid with SasPay's amounts and its Facture number, and its credits
 * written as `purchase:<id>`. Only the call that moves it out of PENDING does
 * this; the Registre's unique reference guards it once more.
 */
export async function settlePurchase(prisma: Db, purchaseId: string, verdict: SasPayVerdict): Promise<void> {
  const now = new Date();
  if (verdict.status === 'PENDING') {
    await prisma.creditPurchase.update({ where: { id: purchaseId }, data: { checkedAt: now } });
    return;
  }
  if (verdict.status !== 'SUCCESS') {
    await prisma.creditPurchase.updateMany({
      where: { id: purchaseId, status: 'PENDING' },
      data: { status: 'FAILED', checkedAt: now, settledAt: now },
    });
    return;
  }
  const decimal = (value: string | null) => (value === null ? undefined : value);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.creditPurchase.updateMany({
      where: { id: purchaseId, status: { not: 'SUCCESS' } },
      data: {
        status: 'SUCCESS',
        fee: decimal(verdict.fee),
        charged: decimal(verdict.charged),
        netAmount: decimal(verdict.netAmount),
        settledCurrency: verdict.currency,
        checkedAt: now,
        settledAt: now,
      },
    });
    if (count === 0) return;
    const purchase = await tx.creditPurchase.findUniqueOrThrow({ where: { id: purchaseId } });
    const year = now.getUTCFullYear();
    const counter = await tx.invoiceCounter.upsert({ where: { year }, create: { year, last: 1 }, update: { last: { increment: 1 } } });
    await tx.creditPurchase.update({ where: { id: purchaseId }, data: { invoiceNumber: invoiceNumber(year, counter.last) } });
    await credit(tx, { accountId: purchase.accountId, delta: purchase.credits, kind: 'PURCHASE', reference: `purchase:${purchaseId}` });
  });
}

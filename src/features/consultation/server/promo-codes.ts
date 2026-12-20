import type { PromoCode } from '@prisma/client';

import { HOLD_LIMIT_MINUTES } from '@/features/consultation/lib/payment';
import { discountFor, nearestCode, PROMO_ERRORS, type PromoService } from '@/features/consultation/lib/promo';
import { MINUTE } from '@/features/consultation/lib/slots';
import type { Db } from '@/features/consultation/server/booking-calendar';

/** Payments that succeeded with each code, Consultations and Paquets de crédits together: its places used. */
export async function usedCounts(prisma: Db, codeIds: string[]): Promise<Map<string, number>> {
  if (codeIds.length === 0) return new Map();
  const where = { promoCodeId: { in: codeIds }, status: 'SUCCESS' as const };
  const [consultations, purchases] = await Promise.all([
    prisma.consultationPayment.groupBy({ by: ['promoCodeId'], where, _count: { _all: true } }),
    prisma.creditPurchase.groupBy({ by: ['promoCodeId'], where, _count: { _all: true } }),
  ]);
  const used = new Map<string, number>();
  for (const row of [...consultations, ...purchases]) used.set(row.promoCodeId!, (used.get(row.promoCodeId!) ?? 0) + row._count._all);
  return used;
}

type Verdict = { ok: true; code: PromoCode; used: number } | { ok: false; error: string; suggestion?: string | null };

/**
 * Whether `code` can be used by this Compte on `service` now. Applying
 * counts the places paid (`SUCCESS`), Consultations and Paquets de crédits
 * together. Just before paying (`paying`, behind BOOKING_LOCK), the payments
 * still on their way with it count too, except this booking's own: so two
 * people can't both get the last place, and the cap is never exceeded.
 */
export async function checkPromo(
  prisma: Db,
  opts: { code: string; accountId: string; consultationId?: string; service: PromoService; now: Date; paying?: boolean },
): Promise<Verdict> {
  const found = await prisma.promoCode.findFirst({ where: { code: opts.code, deletedAt: null } });
  if (!found) {
    const live = await prisma.promoCode.findMany({
      where: { deletedAt: null, OR: [{ endsAt: null }, { endsAt: { gt: opts.now } }] },
      select: { code: true },
    });
    return { ok: false, error: PROMO_ERRORS.unknown, suggestion: nearestCode(opts.code, live.map((c) => c.code)) };
  }
  if (!found.services.includes(opts.service)) return { ok: false, error: PROMO_ERRORS.service };
  if (found.endsAt && found.endsAt <= opts.now) return { ok: false, error: PROMO_ERRORS.ended };

  const paid = { promoCodeId: found.id, status: 'SUCCESS' as const };
  const used = (await prisma.consultationPayment.count({ where: paid })) + (await prisma.creditPurchase.count({ where: paid }));
  if (found.places !== null) {
    let onTheWay = 0;
    if (opts.paying) {
      const pending = { promoCodeId: found.id, status: 'PENDING' as const, createdAt: { gt: new Date(opts.now.getTime() - HOLD_LIMIT_MINUTES * MINUTE) } };
      onTheWay =
        (await prisma.consultationPayment.count({
          where: { ...pending, ...(opts.consultationId ? { consultationId: { not: opts.consultationId } } : {}) },
        })) + (await prisma.creditPurchase.count({ where: pending }));
    }
    if (used + onTheWay >= found.places) return { ok: false, error: opts.paying ? PROMO_ERRORS.lastPlace : PROMO_ERRORS.soldOut };
  }
  if (found.oncePerAccount) {
    const mine =
      (await prisma.consultationPayment.count({ where: { ...paid, consultation: { accountId: opts.accountId } } })) +
      (await prisma.creditPurchase.count({ where: { ...paid, accountId: opts.accountId } }));
    if (mine > 0) return { ok: false, error: PROMO_ERRORS.used };
  }
  return { ok: true, code: found, used };
}

/** A code as the checkout shows it: the reduction on the price, the places left, the end. */
export function promoView(code: PromoCode, price: number, used: number) {
  return {
    code: code.code,
    reductionType: code.reductionType,
    reductionValue: code.reductionValue,
    discount: discountFor(price, code),
    places: code.places,
    placesLeft: code.places === null ? null : Math.max(0, code.places - used),
    endsAt: code.endsAt,
  };
}
export type PromoView = ReturnType<typeof promoView>;

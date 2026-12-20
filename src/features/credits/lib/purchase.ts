import { isSupportedCountry } from 'libphonenumber-js/min';
import { z } from 'zod';

import { toE164 } from '@/features/consultation/lib/booking';

/**
 * Buying a Paquet de crédits through SasPay (#195, docs/design/credits.md).
 * The rules the Recharger screen and the server share.
 */

/** Why « Payer » was refused, each with its own message. */
export const PURCHASE_ERRORS = {
  /** No SasPay key here: the screen says payment opens soon. */
  closed: 'PAYMENT_CLOSED',
  /** The pack is no longer sold. */
  pack: 'PACK_UNAVAILABLE',
  /** That network is not offered in that country (any more). */
  network: 'NETWORK_UNAVAILABLE',
  /** Orange Money CI / BF: the USSD code is missing or was refused. */
  otp: 'OTP_REQUIRED',
  /** SasPay refused at once: nothing was charged. */
  refused: 'PAYMENT_REFUSED',
  /** Too many tries in a short time. */
  tooMany: 'TOO_MANY_PURCHASES',
} as const;

/** At most this many purchases started per Account in PURCHASE_WINDOW_MINUTES. */
export const PURCHASE_LIMIT = 5;
export const PURCHASE_WINDOW_MINUTES = 10;

const phoneIn = <T extends { phone: string; country: string }>(value: T, ctx: z.RefinementCtx) => {
  const phone = toE164(value.phone, value.country);
  if (!phone) {
    ctx.addIssue({ code: 'custom', path: ['phone'], message: 'phone' });
    return z.NEVER;
  }
  return { ...value, phone };
};

const country = z.string().refine(isSupportedCountry, 'country');
const phone = z.string().trim().min(4).max(30);

/**
 * A Mobile Money network SasPay pushes to (or opens a page for), or card on
 * SasPay's card page. Card asks a number too: SasPay needs one for every payer.
 */
const method = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('network'),
      country,
      network: z.string().trim().min(2).max(40),
      phone,
      otp: z
        .string()
        .trim()
        .regex(/^\d{4,8}$/, 'otp')
        .optional(),
    })
    .transform(phoneIn),
  z.object({ kind: z.literal('card'), country, phone }).transform(phoneIn),
]);

export const purchaseInputSchema = z.object({
  packId: z.string().min(1).max(40),
  locale: z.enum(['fr', 'en']).default('fr'),
  /** A Code promo typed on the screen, checked again just before paying. */
  promoCode: z.string().trim().min(1).max(40).optional(),
  method,
});
export type PurchaseInput = z.output<typeof purchaseInputSchema>;

/** « Appliquer » a Code promo to a pack: shows the reduction before paying. */
export const purchasePromoSchema = z.object({ packId: z.string().min(1).max(40), code: z.string().trim().min(1).max(40) });

export const purchaseRefSchema = z.object({ purchaseId: z.uuid(), force: z.boolean().optional() });

/** Where SasPay brings the payer back, and where the purchase is followed. */
export const purchasePath = (purchaseId: string): string => `/mon-espace/credits/achat/${purchaseId}`;

/** A paid purchase's Facture (PDF), for its own Account only. */
export const purchaseInvoicePath = (purchaseId: string): string => `/api/credits/invoices/${purchaseId}`;

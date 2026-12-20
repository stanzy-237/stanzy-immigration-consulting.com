'use client';

import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { TRPCClientError } from '@trpc/client';
import { Check, ChevronRight, Lock, Tag, X } from 'lucide-react';
import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState, type FormEvent, type ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { NetworkMark, openSasPay } from '@/features/consultation/components/payment-step';
import { toE164 } from '@/features/consultation/lib/booking';
import { countries } from '@/features/consultation/lib/countries';
import { feeFor } from '@/features/consultation/lib/payment-fees';
import { fcfa } from '@/features/consultation/lib/slot-format';
import { LABEL_CLASS, PRESS } from '@/features/consultation/lib/styles';
import { purchasePath } from '@/features/credits/lib/purchase';
import { useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';
import type { RouterOutputs } from '@/trpc/types';

type Offer = RouterOutputs['credits']['offer'];
type Promo = { code: string; discount: number };
type Variant = 'page' | 'sheet';

const CARD = 'rounded-3xl border border-fog-light bg-white';
const label = 'text-body-sm leading-5 font-semibold text-ink';

/**
 * Recharger (Paper `Crédits · 2 Recharger · Desktop`, `Crédits · 2 Feuille
 * Recharger · Mobile`): a pack, a way to pay from SasPay's networks (never a
 * fixed list), an optional Code promo, the total with SasPay's fees on top,
 * then « Payer ». The page follows the purchase at `achat/<id>`.
 */
export function RechargeForm({ variant }: { variant: Variant }): ReactNode {
  const trpc = useTRPC();
  const { data: offer } = useSuspenseQuery(trpc.credits.offer.queryOptions());
  const [country, setCountry] = useState(offer.last?.country && offer.last.country !== 'XX' ? offer.last.country : 'CM');
  return (
    <QueryBoundary fallback={<RechargeSkeleton variant={variant} />}>
      <Form key={country} variant={variant} offer={offer} country={country} onCountry={setCountry} />
    </QueryBoundary>
  );
}

function Form({ variant, offer, country, onCountry }: { variant: Variant; offer: Offer; country: string; onCountry: (c: string) => void }): ReactNode {
  const t = useTranslations('Credits');
  const tp = useTranslations('Consultation.reservation.payment');
  const locale = useLocale();
  const router = useRouter();
  const trpc = useTRPC();
  const id = useId();
  const { data: balance } = useSuspenseQuery(trpc.credits.balance.queryOptions());
  const { data: options } = useSuspenseQuery(trpc.credits.paymentOptions.queryOptions({ country }));

  const all = countries(locale);
  const place = all.find((c) => c.code === country);
  const [packId, setPackId] = useState(offer.packs[Math.min(1, offer.packs.length - 1)]?.id ?? null);
  const pack = offer.packs.find((p) => p.id === packId) ?? null;
  const lastHere = offer.last?.country === country ? offer.last : null;
  const [chosen, setChosen] = useState(
    options.networks.find((n) => n.code === lastHere?.network)?.code ?? options.networks[0]?.code ?? 'card',
  );
  const network = options.networks.find((n) => n.code === chosen) ?? null;
  const [phone, setPhone] = useState(lastHere?.phone ? (parsePhoneNumberFromString(lastHere.phone)?.formatNational() ?? '') : '');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<'phone' | 'otp' | 'refused' | null>(null);
  const [picking, setPicking] = useState(variant === 'page' ? false : !phone);
  const [promo, setPromo] = useState<Promo | null>(null);
  const [otherCountry, setOtherCountry] = useState(false);
  const [promoGone, setPromoGone] = useState<string | null>(null);

  const buy = useMutation(trpc.credits.buy.mutationOptions());

  if (offer.packs.length === 0) return <p className={cn(CARD, 'p-6 text-body-sm text-slate')}>{t('recharge.noPacks')}</p>;
  if (!options.open) return <p className="rounded-xl bg-ice-blue px-4 py-3.5 text-body-sm leading-5 text-ink">{t('recharge.closed')}</p>;

  const price = pack?.price ?? 0;
  // A code's reduction is worked out on the pack it was applied to.
  const discount = promo ? Math.min(promo.discount, price) : 0;
  const toPay = price - discount;
  const fee = network?.tiers ? feeFor(toPay, network.tiers) : null;
  const total = fee === null ? toPay : toPay + fee;
  const card = !network && options.card;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pack) return;
    setError(null);
    if (!toE164(phone, country)) {
      setPicking(true);
      return setError('phone');
    }
    if (network?.otpRequired && !/^\d{4,8}$/.test(otp.trim())) {
      setPicking(true);
      return setError('otp');
    }
    const method = network
      ? { kind: 'network' as const, country, network: network.code, phone, ...(network.otpRequired ? { otp: otp.trim() } : {}) }
      : { kind: 'card' as const, country, phone };
    // SasPay's page opens in a tab made now, in the click, so the browser doesn't block it.
    const tab = network ? null : window.open('', '_blank');
    try {
      const started = await buy.mutateAsync({ packId: pack.id, locale: locale === 'en' ? 'en' : 'fr', method, ...(promo ? { promoCode: promo.code } : {}) });
      if (started.checkoutUrl) openSasPay(started.checkoutUrl, tab);
      else tab?.close();
      router.push(purchasePath(started.purchaseId));
    } catch (failure) {
      tab?.close();
      const code = failure instanceof TRPCClientError ? failure.message : null;
      if (code === 'OTP_REQUIRED') return setError('otp');
      if (code === 'PAYMENT_REFUSED' || code === 'NETWORK_UNAVAILABLE') return setError('refused');
      if (code?.startsWith('PROMO_')) {
        setPromoGone(promo?.code ?? '');
        return setPromo(null);
      }
      toast.add({ title: code === 'TOO_MANY_PURCHASES' ? t('recharge.tooMany') : tp('error'), type: 'error' });
    }
  }

  const tiles = (
    <div className="grid grid-cols-3 gap-2.5 lg:gap-3">
      {offer.packs.map((p) => {
        const on = p.id === packId;
        return (
          <label
            key={p.id}
            className={cn(
              'relative flex cursor-pointer flex-col items-center gap-1 rounded-2xl p-3 text-center transition-colors duration-150 ease-standard lg:items-start lg:p-4 lg:text-left',
              on ? 'border-2 border-navy-deep bg-ice-blue' : 'border border-fog-light bg-white hover:border-fog',
            )}
          >
            <input type="radio" name={`${id}-pack`} checked={on} onChange={() => setPackId(p.id)} className="peer sr-only" />
            <span className="font-heading text-h3 leading-8 font-extrabold text-navy-deep lg:text-h2 lg:leading-11">{p.credits}</span>
            <span className={cn(LABEL_CLASS, 'text-slate')}>{t('recharge.creditsUpper')}</span>
            <span className="mt-1 text-caption font-bold text-ink lg:text-body-sm">{fcfa(p.price, locale)}</span>
            {on ? (
              <span aria-hidden={true} className="absolute top-3 right-3 hidden size-5 items-center justify-center rounded-full bg-navy-deep lg:flex">
                <Check className="size-3 text-white" strokeWidth={3} />
              </span>
            ) : null}
            <span aria-hidden={true} className="pointer-events-none absolute inset-0 rounded-2xl peer-focus-visible:ring-2 peer-focus-visible:ring-navy-deep" />
          </label>
        );
      })}
    </div>
  );

  const fields = (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-xl bg-off-white px-4 py-3">
        <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <p className="text-body-sm leading-5 text-ink">{tp.rich('country', { country: place?.name ?? country, b: (c) => <b className="whitespace-nowrap">{c}</b> })}</p>
          <button type="button" onClick={() => setOtherCountry((v) => !v)} aria-expanded={otherCountry} className="shrink-0 text-body-sm font-semibold text-ink underline underline-offset-2">
            {tp('otherCountry')}
          </button>
        </div>
        {otherCountry ? (
          <label className="flex flex-col gap-1.5">
            <span className="sr-only">{tp('countryLabel')}</span>
            <select value={country} onChange={(e) => onCountry(e.target.value)} className="h-12 rounded-lg border border-fog bg-white px-3 text-body text-ink">
              {all.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {options.networks.length > 0 ? (
        <fieldset className="flex flex-col gap-2.5">
          <legend className={cn(label, 'mb-2.5')}>{tp('payWith')}</legend>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {options.networks.map((n) => {
              const on = n.code === chosen;
              return (
                <label
                  key={n.code}
                  className={cn(
                    'flex cursor-pointer items-center gap-3.5 rounded-2xl bg-white p-4',
                    on ? 'border-2 border-navy-deep' : 'border border-fog-light hover:border-fog',
                  )}
                >
                  <input type="radio" name={`${id}-network`} checked={on} onChange={() => setChosen(n.code)} className="peer sr-only" />
                  <NetworkMark code={n.code} name={n.name} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body leading-5.5 font-bold text-ink">{n.name}</span>
                    <span className="text-caption leading-4 text-slate">{n.otpRequired ? tp('withCode') : tp('onPhone')}</span>
                  </span>
                  <span
                    aria-hidden={true}
                    className={cn('size-5 shrink-0 rounded-full bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-navy-deep', on ? 'border-6 border-navy-deep' : 'border-2 border-fog')}
                  />
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : options.card ? (
        <p className="rounded-xl bg-iris-tint px-4 py-3.5 text-body-sm leading-5 text-iris">
          {tp('noMobileMoney', { country: place?.name ?? country })} {tp('noMobileMoneyLead')}
        </p>
      ) : (
        <p role="alert" className="rounded-xl bg-blush px-4 py-3.5 text-body-sm leading-5 text-rouge">
          {tp('noWay')}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-phone`} className={label}>
          {network ? tp('number', { network: network.name }) : t('recharge.cardPhone')}
        </label>
        <div className={cn('flex h-14 items-center gap-3 rounded-xl border-2 bg-white px-4 focus-within:border-navy-deep', error === 'phone' ? 'border-rouge' : 'border-fog')}>
          <span className="border-r border-fog-light pr-3 text-body leading-5.5 font-bold text-ink">{place?.dial}</span>
          <input
            id={`${id}-phone`}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={error === 'phone'}
            className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none"
          />
        </div>
        {error === 'phone' ? (
          <p role="alert" className="text-caption leading-4 font-semibold text-rouge">
            {tp('errors.phone')}
          </p>
        ) : null}
      </div>
      {network?.otpRequired ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-off-white p-5">
          <p className="text-body-sm leading-5 text-ink">{network.otpInstructions || tp('otpFallback')}</p>
          <label htmlFor={`${id}-otp`} className={label}>
            {tp('otpEnter')}
          </label>
          <input
            id={`${id}-otp`}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            aria-invalid={error === 'otp'}
            className={cn('h-14 w-56 rounded-xl border-2 bg-white px-4 font-heading text-h4 font-bold tracking-wide text-ink outline-none focus:border-navy-deep', error === 'otp' ? 'border-rouge' : 'border-fog')}
          />
          {error === 'otp' ? (
            <p role="alert" className="text-caption leading-4 font-semibold text-rouge">
              {tp('errors.otp')}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  const alerts = (
    <>
      {promoGone !== null ? (
        <p role="alert" className="rounded-xl bg-honey-tint px-4 py-3.5 text-body-sm leading-5 text-honey">
          {t('recharge.promoGone', { code: promoGone })}
        </p>
      ) : null}
      {error === 'refused' ? (
        <p role="alert" className="rounded-xl bg-blush px-4 py-3.5 text-body-sm leading-5 text-rouge">
          {tp('errors.refused')}
        </p>
      ) : null}
    </>
  );

  const lines = (
    <dl className="flex flex-col gap-2.5 text-body-sm leading-5">
      <div className="flex justify-between gap-3">
        <dt className="text-slate">{t('recharge.packRow', { count: pack?.credits ?? 0 })}</dt>
        <dd className={cn('text-ink', promo && 'text-slate line-through')}>{fcfa(price, locale)}</dd>
      </div>
      {promo ? (
        <div className="flex items-center justify-between gap-3">
          <dt>
            <PromoChip code={promo.code} amount={fcfa(discount, locale)} onRemove={() => setPromo(null)} />
          </dt>
          <dd className="font-bold text-leaf">−{fcfa(discount, locale)}</dd>
        </div>
      ) : null}
      <div className="flex justify-between gap-3">
        <dt className="text-slate">{network ? tp('feesFor', { network: network.name }) : tp('fees')}</dt>
        <dd className="text-ink">{fee === null ? tp('feesBySasPay') : `+${fcfa(fee, locale)}`}</dd>
      </div>
    </dl>
  );

  const payButton = (
    <button
      type="submit"
      disabled={buy.isPending || !pack || (!network && !card)}
      className={cn('flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-rouge px-6 font-heading text-body font-bold text-white hover:bg-crimson disabled:opacity-60', PRESS)}
    >
      <Lock aria-hidden={true} className="size-4" strokeWidth={2.5} />
      {network ? tp('pay', { amount: fcfa(total, locale) }) : tp('payCard')}
    </button>
  );

  if (variant === 'sheet') {
    return (
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <p className="font-heading text-h3 leading-8 font-extrabold tracking-tight text-navy-deep">{t('recharge.sheetTitle')}</p>
          <p className="text-body-sm text-slate">{t.rich('recharge.currentShort', { count: balance.balance, b: (c) => <b className="text-ink">{c}</b> })}</p>
        </div>
        {tiles}
        <div className="flex items-center gap-3 border-b border-fog-light pb-3">
          <NetworkMark code={network?.code ?? null} name={network?.name ?? options.card?.name ?? null} className="size-8" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body-sm font-bold text-ink">{network?.name ?? options.card?.name}</span>
            {phone ? <span className="text-caption text-slate">{`${place?.dial ?? ''} ${phone}`}</span> : null}
          </div>
          <button type="button" aria-expanded={picking} onClick={() => setPicking((v) => !v)} className="text-body-sm font-bold text-ink underline underline-offset-2">
            {t('recharge.change')}
          </button>
        </div>
        {picking ? fields : null}
        <PromoRow packId={pack?.id ?? null} promo={promo} onApplied={(p) => (setPromo(p), setPromoGone(null))} compact={true} />
        {lines}
        <div className="flex items-baseline justify-between">
          <span className="font-heading text-body font-bold text-ink">{t('recharge.totalShort')}</span>
          <span className="font-heading text-h3 leading-8 font-extrabold text-navy-deep">{fcfa(total, locale)}</span>
        </div>
        {alerts}
        {payButton}
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <section className={cn(CARD, 'flex flex-col gap-5 p-6')}>
          <div className="flex items-center justify-between gap-3">
            <StepTitle n={1} text={t('recharge.stepPack')} />
            <p className="text-body-sm text-slate">{t.rich('recharge.current', { count: t('count', { count: balance.balance }), b: (c) => <b className="text-ink">{c}</b> })}</p>
          </div>
          {tiles}
        </section>
        <section className="flex flex-col gap-5 rounded-3xl border-2 border-navy-deep bg-white p-6">
          <StepTitle n={2} text={t('recharge.stepPay')} />
          {fields}
          {alerts}
          {payButton}
          <p className="text-center text-caption leading-4 text-slate">{network ? tp('fine') : tp('fineCard')}</p>
        </section>
      </div>
      <aside className="flex w-full flex-col gap-3 lg:sticky lg:top-24 lg:w-96 lg:shrink-0">
        <div className={cn(CARD, 'flex flex-col gap-5 p-6')}>
          <div className="flex flex-col gap-1">
            <p className={cn(LABEL_CLASS, 'text-slate')}>{t('recharge.summaryEyebrow')}</p>
            <p className="font-heading text-h4 font-bold text-ink">{t('recharge.summaryTitle', { count: pack?.credits ?? 0 })}</p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-off-white p-4">
            <CreditsCoin />
            <div className="flex flex-col">
              <span className="text-caption text-slate">{t('recharge.after')}</span>
              <span className="text-body-sm font-bold text-ink">{t('recharge.afterValue', { balance: balance.balance, credits: pack?.credits ?? 0 })}</span>
            </div>
          </div>
          <ul className="flex flex-col gap-2 text-body-sm text-ink">
            {(['perk1', 'perk2', 'perk3'] as const).map((key) => (
              <li key={key} className="flex items-center gap-2">
                <Check aria-hidden={true} className="size-4 shrink-0 text-leaf" strokeWidth={2.6} />
                {t(`recharge.${key}`)}
              </li>
            ))}
          </ul>
          <div className="border-t border-fog-light" />
          {lines}
          {promo ? null : <PromoRow packId={pack?.id ?? null} promo={promo} onApplied={(p) => (setPromo(p), setPromoGone(null))} />}
          <div className="flex items-baseline justify-between border-t border-fog-light pt-4">
            <span className="font-heading text-body font-bold text-ink">{t('recharge.total')}</span>
            <span className="font-heading text-h3 leading-8 font-extrabold text-navy-deep">{fcfa(total, locale)}</span>
          </div>
        </div>
        <p className="text-caption leading-4 text-slate">{t('recharge.note')}</p>
      </aside>
    </form>
  );
}

function StepTitle({ n, text }: { n: number; text: string }): ReactNode {
  return (
    <h2 className="flex items-center gap-3 font-heading text-h4 font-bold text-ink">
      <span aria-hidden={true} className="flex size-7 items-center justify-center rounded-full bg-navy-deep text-caption font-extrabold text-white">
        {n}
      </span>
      {text}
    </h2>
  );
}

/** The small token of « Solde après l'achat ». */
function CreditsCoin(): ReactNode {
  return (
    <span aria-hidden={true} className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-navy-deep bg-white">
      <span className="size-3 rounded-full bg-rouge" />
    </span>
  );
}

function PromoChip({ code, amount, onRemove }: { code: string; amount: string; onRemove: () => void }): ReactNode {
  const t = useTranslations('Credits.recharge');
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-leaf bg-leaf-tint px-2.5 py-1 text-caption font-bold text-leaf">
      <Tag aria-hidden={true} className="size-3" strokeWidth={2.4} />
      {t('promoChip', { code, amount })}
      <button type="button" onClick={onRemove} aria-label={t('promoRemove', { code })} className="-mr-1 rounded-full p-0.5">
        <X aria-hidden={true} className="size-3" strokeWidth={2.6} />
      </button>
    </span>
  );
}

/** « Code promo »: typed, checked on the pack, kept until « Payer » checks it again. */
function PromoRow({ packId, promo, onApplied, compact = false }: { packId: string | null; promo: Promo | null; onApplied: (p: Promo) => void; compact?: boolean }): ReactNode {
  const t = useTranslations('Credits.recharge');
  const trpc = useTRPC();
  const id = useId();
  const [open, setOpen] = useState(!compact);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const apply = useMutation(trpc.credits.applyPromo.mutationOptions());
  if (promo) return null;

  async function onApply() {
    if (!packId || !code.trim()) return;
    setError(null);
    try {
      onApplied(await apply.mutateAsync({ packId, code }));
      setCode('');
    } catch (failure) {
      const [reason, suggestion] = (failure instanceof TRPCClientError ? failure.message : '').split(':');
      const known = ['PROMO_UNKNOWN', 'PROMO_ENDED', 'PROMO_SOLD_OUT', 'PROMO_USED', 'PROMO_NOT_FOR_SERVICE', 'PROMO_LAST_PLACE'] as const;
      const key = known.find((k) => k === reason);
      setError(suggestion ? t('promoSuggest', { code: suggestion }) : key ? t(`promoErrors.${key}`) : t('promoErrors.PROMO_UNKNOWN'));
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-3 border-b border-fog-light pb-3 text-left text-body-sm font-semibold text-ink">
        <Tag aria-hidden={true} className="size-4" strokeWidth={2.2} />
        <span className="flex-1">{t('promo')}</span>
        <ChevronRight aria-hidden={true} className="size-4" />
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-promo`} className="text-caption font-semibold text-slate">
        {t('promo')}
      </label>
      <div className="flex gap-2">
        <input
          id={`${id}-promo`}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void onApply();
            }
          }}
          placeholder={t('promoPlaceholder')}
          aria-invalid={error !== null}
          className="h-11 min-w-0 flex-1 rounded-xl border-2 border-fog bg-white px-3 text-body-sm font-semibold tracking-wide text-ink uppercase outline-none focus:border-navy-deep"
        />
        <button type="button" onClick={() => void onApply()} disabled={apply.isPending || !code.trim()} className="h-11 rounded-xl bg-navy-deep px-4 text-body-sm font-bold text-white disabled:opacity-60">
          {t('promoApply')}
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-caption font-semibold text-rouge">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function RechargeSkeleton({ variant }: { variant: Variant }): ReactNode {
  if (variant === 'sheet') {
    return (
      <div aria-hidden={true} className="flex flex-col gap-4">
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-14 rounded-full" />
      </div>
    );
  }
  return (
    <div aria-hidden={true} className="flex flex-col gap-6 lg:flex-row">
      <div className="flex flex-1 flex-col gap-5">
        <Skeleton className="h-48 rounded-3xl" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
      <Skeleton className="h-96 rounded-3xl lg:w-96" />
    </div>
  );
}

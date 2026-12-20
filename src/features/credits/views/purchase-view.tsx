'use client';

import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, FileText } from 'lucide-react';
import Image from 'next/image';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import { RefusedIllustration, SecurePageIllustration, VerifyingIllustration, OnTheWayIllustration } from '@/features/consultation/components/payment-illustrations';
import { NetworkMark, openSasPay } from '@/features/consultation/components/payment-step';
import { PhoneIllustration } from '@/features/consultation/components/step-illustrations';
import { isFcfa, money } from '@/features/consultation/lib/money';
import { CARD_NETWORK } from '@/features/consultation/lib/payment';
import { fcfa } from '@/features/consultation/lib/slot-format';
import { LABEL_CLASS, PRESS } from '@/features/consultation/lib/styles';
import { SiteFooter } from '@/features/landing/components/site-footer';
import { SiteNav } from '@/features/landing/components/site-nav';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';
import type { RouterOutputs } from '@/trpc/types';

type Purchase = RouterOutputs['credits']['purchase'];
const DOUALA = 'Africa/Douala';
/** Still PENDING after this long: « C'est plus long que prévu ». */
const SLOW_MS = 3 * 60 * 1000;
const POLL_MS = 4000;

/**
 * `mon-espace/credits/achat/<id>`: one purchase as SasPay settles it. The
 * states are the Consultation's `Paiement v2` (téléphone, page SasPay,
 * vérification, refusé, toujours en attente) with the pack in place of the
 * slot; `SUCCESS` shows « Crédits ajoutés » (`Crédits · 3`).
 */
export function PurchaseView({ purchaseId }: { purchaseId: string }): ReactNode {
  return (
    <>
      <SiteNav />
      <main className="flex min-h-screen flex-col bg-off-white">
        <QueryBoundary fallback={<PurchaseSkeleton />}>
          <Follow purchaseId={purchaseId} />
        </QueryBoundary>
      </main>
      <SiteFooter />
    </>
  );
}

function Follow({ purchaseId }: { purchaseId: string }): ReactNode {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data, dataUpdatedAt } = useSuspenseQuery({
    ...trpc.credits.purchase.queryOptions({ purchaseId }),
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? POLL_MS : false),
  });
  const [checking, setChecking] = useState(false);

  async function checkNow() {
    setChecking(true);
    try {
      const fresh = await queryClient.fetchQuery(trpc.credits.purchase.queryOptions({ purchaseId, force: true }));
      queryClient.setQueryData(trpc.credits.purchase.queryKey({ purchaseId }), fresh);
    } finally {
      setChecking(false);
    }
  }

  if (data.status === 'SUCCESS') return <CreditsAdded purchase={data} />;
  return <Progress purchase={data} now={dataUpdatedAt} checking={checking} onCheck={checkNow} />;
}

/** `now`: when the purchase was last read (every few seconds while PENDING). */
function Progress({ purchase, now, checking, onCheck }: { purchase: Purchase; now: number; checking: boolean; onCheck: () => void }): ReactNode {
  const t = useTranslations('Credits.purchase');
  const locale = useLocale();
  const amount = fcfa(purchase.amount, locale);
  const slow = now - new Date(purchase.createdAt).getTime() > SLOW_MS;
  const screen =
    purchase.status === 'FAILED' ? 'failed' : slow ? 'slow' : purchase.checkoutUrl ? 'page' : purchase.network === CARD_NETWORK ? 'verifying' : 'phone';
  const Art = { failed: RefusedIllustration, slow: OnTheWayIllustration, page: SecurePageIllustration, verifying: VerifyingIllustration, phone: PhoneIllustration }[screen];
  const title = { failed: t('failedTitle'), slow: t('slowTitle'), page: t('pageTitle'), verifying: t('verifyingTitle'), phone: t('phoneTitle') }[screen];
  const lead = {
    failed: t('failedLead'),
    slow: t('slowLead'),
    page: t('pageLead'),
    verifying: t('verifyingLead'),
    phone: t('phoneLead', { amount, phone: purchase.phone ?? '' }),
  }[screen];

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-5 pt-8 pb-16 lg:pt-14">
      <Link href="/mon-espace/credits" className="flex items-center gap-1.5 self-start text-body-sm font-semibold text-slate hover:text-ink">
        <ArrowLeft aria-hidden={true} className="size-4" />
        {t('back')}
      </Link>
      <div className="flex flex-col items-center gap-5 rounded-3xl border border-fog-light bg-white p-6 text-center lg:p-8">
        <Art className="size-36" />
        <div aria-live="polite" className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 leading-8 font-extrabold tracking-tight text-ink">{title}</h1>
          <p className="text-body leading-6 text-slate">{lead}</p>
        </div>
        <div className="flex w-full items-center gap-3 rounded-2xl bg-off-white p-4 text-left">
          <NetworkMark code={purchase.network} name={purchase.networkName} />
          <div className="flex flex-1 flex-col">
            <span className="text-body-sm font-bold text-ink">{`${purchase.credits} · ${purchase.networkName ?? ''}`}</span>
            <span className="text-caption text-slate">{amount}</span>
          </div>
        </div>
        {screen === 'page' && purchase.checkoutUrl ? (
          <button type="button" onClick={() => openSasPay(purchase.checkoutUrl!)} className={cn('flex h-12 w-full items-center justify-center gap-2 rounded-full bg-navy-deep font-heading text-body font-bold text-white', PRESS)}>
            <ExternalLink aria-hidden={true} className="size-4" />
            {t('pageOpen')}
          </button>
        ) : null}
        {screen === 'failed' ? (
          <Link href="/mon-espace/credits/recharger" className={cn('flex h-12 w-full items-center justify-center rounded-full bg-rouge font-heading text-body font-bold text-white', PRESS)}>
            {t('retry')}
          </Link>
        ) : (
          <button type="button" onClick={onCheck} disabled={checking} className="text-body-sm font-bold text-ink underline underline-offset-2 disabled:opacity-60">
            {checking ? t('checking') : t('checkNow')}
          </button>
        )}
      </div>
    </div>
  );
}

/** `Crédits · 3 Crédits ajoutés`: Stanzy waves, the new balance, the receipt with its Facture. */
function CreditsAdded({ purchase }: { purchase: Purchase }): ReactNode {
  const t = useTranslations('Credits.purchase');
  const tCount = useTranslations('Credits');
  const locale = useLocale();
  const format = useFormatter();
  const firstName = purchase.firstName;
  const balance = purchase.balance ?? purchase.credits;
  const paid = purchase.charged ?? purchase.amount + (purchase.fee ?? 0);
  const show = (n: number) => (isFcfa(purchase.currency) ? fcfa(n, locale) : money(n, purchase.currency, locale));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-5 pt-10 pb-16 lg:flex-row lg:items-start lg:gap-12 lg:px-7 lg:pt-18 lg:pb-24">
      <div className="flex flex-1 flex-col gap-6">
        <div className="relative size-38 self-center overflow-hidden rounded-full bg-leaf-tint lg:self-start">
          <Image unoptimized={true} src="/stanzy/wave.svg" alt="" width={150} height={262} className="absolute top-3 left-1/2 h-auto w-30 -translate-x-1/2" />
        </div>
        <div className="flex flex-col gap-3 text-center lg:text-left">
          <h1 className="font-heading text-h2 leading-11 font-extrabold tracking-tight text-ink lg:text-h1 lg:leading-14">{t('addedTitle', { name: firstName })}</h1>
          <p className="text-body leading-6 text-slate lg:text-body-lg lg:leading-7">{t('addedLead', { count: purchase.credits })}</p>
        </div>
        <div className="flex flex-col gap-5 rounded-3xl bg-navy-deep p-6 text-white lg:p-7">
          <div className="flex items-center gap-4">
            <div className="flex w-16 shrink-0 flex-col items-center rounded-xl bg-white py-2">
              <span className={cn(LABEL_CLASS, 'text-rouge')}>{t('balanceBadge')}</span>
              <span className="font-heading text-h3 leading-7 font-extrabold text-ink">{balance}</span>
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-heading text-h4 leading-6.5 font-bold">{t('newBalance', { count: balance })}</p>
              <p className="text-body-sm leading-5 text-white/80">{t('newBalanceSub', { before: balance - purchase.credits, credits: purchase.credits })}</p>
            </div>
          </div>
          <p className="text-body-sm leading-5 text-white/90">{t('costsNote')}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/outils" className={cn('flex h-12 flex-1 items-center justify-center rounded-full bg-rouge font-heading text-body font-bold text-white hover:bg-crimson', PRESS)}>
              {t('useTool')}
            </Link>
            <Link href="/mon-espace/credits" className={cn('flex h-12 flex-1 items-center justify-center rounded-full bg-white font-heading text-body font-bold text-ink', PRESS)}>
              {t('seeCredits')}
            </Link>
          </div>
        </div>
      </div>

      <section aria-label={t('invoiceEyebrow', { number: purchase.invoiceNumber ?? '' })} className="flex w-full flex-col gap-4 rounded-3xl border border-fog-light bg-white p-6 lg:w-96 lg:shrink-0">
        <p className={cn(LABEL_CLASS, 'text-slate')}>{t('invoiceEyebrow', { number: purchase.invoiceNumber ?? '' })}</p>
        <dl className="flex flex-col gap-2.5 text-body-sm leading-5">
          <div className="flex justify-between gap-3">
            <dt className="text-slate">{tCount('recharge.packRow', { count: purchase.credits })}</dt>
            <dd className="text-ink">{fcfa(purchase.price, locale)}</dd>
          </div>
          {purchase.discount > 0 ? (
            <div className="flex justify-between gap-3 font-bold text-leaf">
              <dt>{purchase.promoCode}</dt>
              <dd>−{fcfa(purchase.discount, locale)}</dd>
            </div>
          ) : null}
          {purchase.fee !== null ? (
            <div className="flex justify-between gap-3">
              <dt className="text-slate">{purchase.networkName ? t('fees', { network: purchase.networkName }) : t('feesShort')}</dt>
              <dd className="text-ink">+{show(purchase.fee)}</dd>
            </div>
          ) : null}
        </dl>
        <div className="flex items-baseline justify-between border-t border-fog-light pt-4">
          <span className="font-heading text-body font-bold text-ink">{t('paid')}</span>
          <span className="font-heading text-h3 leading-8 font-extrabold text-navy-deep">{show(paid)}</span>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-off-white p-3">
          <NetworkMark code={purchase.network} name={purchase.networkName} className="size-8" />
          <div className="flex flex-col text-caption leading-4 text-ink">
            <span>{[purchase.networkName, purchase.phone].filter(Boolean).join(' · ')}</span>
            {purchase.settledAt ? (
              <span className="text-slate">{t('paidOn', { date: format.dateTime(new Date(purchase.settledAt), { dateStyle: 'medium', timeStyle: 'short', timeZone: DOUALA }) })}</span>
            ) : null}
          </div>
        </div>
        {purchase.invoiceUrl ? (
          <a
            href={`${purchase.invoiceUrl}?download`}
            className={cn('flex h-12 items-center justify-center gap-2 rounded-full border-2 border-navy-deep font-heading text-body-sm font-bold text-ink', PRESS)}
          >
            <FileText aria-hidden={true} className="size-4" />
            {t('download')}
          </a>
        ) : null}
      </section>
    </div>
  );
}

function PurchaseSkeleton(): ReactNode {
  return (
    <div aria-hidden={true} className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 pt-14">
      <Skeleton className="h-5 w-28 rounded-lg" />
      <Skeleton className="h-96 rounded-3xl" />
    </div>
  );
}

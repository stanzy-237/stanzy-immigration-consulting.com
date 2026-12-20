'use client';

import { useSuspenseQuery } from '@tanstack/react-query';
import { Coins } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import { fcfa } from '@/features/consultation/lib/slot-format';
import { LABEL_CLASS } from '@/features/consultation/lib/styles';
import { CREDIT_ACTIONS, type CreditAction } from '@/features/credits/lib/actions';
import { SiteFooter } from '@/features/landing/components/site-footer';
import { SiteNav } from '@/features/landing/components/site-nav';
import { TAB_BAR_ROOM } from '@/features/shared/components/space-tab-bar';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';

const DOUALA = 'Africa/Douala';
const CARD = 'rounded-3xl border border-fog-light bg-white';
const isAction = (a: string | null): a is CreditAction => a !== null && (CREDIT_ACTIONS as readonly string[]).includes(a);

/**
 * Mon espace → Mes crédits (#195): the balance of Crédits Stanzy, the packs
 * on sale (paid through SasPay in the next step) and the Registre.
 */
export function MyCreditsView(): ReactNode {
  const t = useTranslations('Credits.space');
  return (
    <>
      <SiteNav />
      <main className={cn('min-h-screen bg-off-white px-4 py-8 sm:py-10 md:py-14', TAB_BAR_ROOM)}>
        <div className="mx-auto flex max-w-5xl flex-col gap-6 sm:gap-8">
          <div className="flex flex-col gap-2">
            <p className={cn(LABEL_CLASS, 'text-slate')}>{t('eyebrow')}</p>
            <h1 className="font-heading text-h3 leading-9 font-extrabold tracking-tight text-navy-deep sm:text-h2 sm:leading-11">{t('title')}</h1>
            <p className="max-w-2xl text-body leading-6 text-slate">{t('lead')}</p>
          </div>
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="flex flex-col gap-6 lg:col-span-2">
              <QueryBoundary fallback={<Skeleton className="h-36 rounded-3xl" />}>
                <Balance />
              </QueryBoundary>
              <QueryBoundary fallback={<Skeleton className="h-56 rounded-3xl" />}>
                <Packs />
              </QueryBoundary>
            </div>
            <div className="lg:col-span-3">
              <QueryBoundary fallback={<Skeleton className="h-80 rounded-3xl" />}>
                <History />
              </QueryBoundary>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

function Balance(): ReactNode {
  const t = useTranslations('Credits');
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.credits.balance.queryOptions());
  return (
    <section aria-labelledby="balance" className="flex items-center gap-4 rounded-3xl bg-navy-deep p-6 text-white">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/10">
        <Coins aria-hidden={true} className="size-7" strokeWidth={2} />
      </span>
      <div className="flex flex-col gap-1">
        <h2 id="balance" className={cn(LABEL_CLASS, 'text-ice-blue')}>
          {t('space.balance')}
        </h2>
        <p className="font-heading text-h2 leading-11 font-extrabold tracking-tight">{t('count', { count: data.balance })}</p>
      </div>
    </section>
  );
}

function Packs(): ReactNode {
  const t = useTranslations('Credits');
  const locale = useLocale();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.credits.offer.queryOptions());
  return (
    <section aria-labelledby="packs" className={cn(CARD, 'flex flex-col gap-4 p-6')}>
      <div className="flex flex-col gap-1">
        <h2 id="packs" className="font-heading text-h4 font-bold text-navy-deep">
          {t('space.packsTitle')}
        </h2>
        <p className="text-body-sm leading-5 text-slate">{t('space.packsLead')}</p>
      </div>
      {data.packs.length === 0 ? (
        <p className="text-body-sm leading-5 text-slate">{t('space.noPacks')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.packs.map((pack) => (
            <li key={pack.id} className="flex items-center justify-between gap-3 rounded-2xl border border-fog-light p-4">
              <div className="flex flex-col">
                <span className="font-heading text-body font-bold text-navy-deep">{t('count', { count: pack.credits })}</span>
                <span className="text-body-sm text-slate">{fcfa(pack.price, locale)}</span>
              </div>
              {/* SasPay checkout lands in the next step of #195. */}
              <button type="button" disabled={true} title={t('space.buySoon')} className="h-10 rounded-full bg-rouge px-4 font-heading text-body-sm font-bold text-white disabled:opacity-50">
                {t('space.buy')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function History(): ReactNode {
  const t = useTranslations('Credits');
  const format = useFormatter();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.credits.history.queryOptions());
  return (
    <section aria-labelledby="history" className={cn(CARD, 'flex flex-col p-6')}>
      <h2 id="history" className="pb-4 font-heading text-h4 font-bold text-navy-deep">
        {t('space.historyTitle')}
      </h2>
      {data.entries.length === 0 ? (
        <p className="text-body-sm leading-5 text-slate">{t('space.historyEmpty')}</p>
      ) : (
        <ul aria-label={t('space.historyLabel')} className="flex flex-col divide-y divide-fog-light">
          {data.entries.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-4 py-3">
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-body text-ink">{isAction(entry.action) ? t(`actions.${entry.action}`) : (entry.note ?? t(`kinds.${entry.kind}`))}</span>
                <span className="text-caption text-slate">
                  {isAction(entry.action) ? `${t(`kinds.${entry.kind}`)} · ` : ''}
                  {format.dateTime(entry.createdAt, { dateStyle: 'medium', timeStyle: 'short', timeZone: DOUALA })}
                </span>
              </div>
              <span className={cn('shrink-0 font-heading text-body font-bold tabular-nums', entry.delta > 0 ? 'text-navy-deep' : 'text-rouge')}>
                {entry.delta > 0 ? '+' : '−'}
                {Math.abs(entry.delta)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

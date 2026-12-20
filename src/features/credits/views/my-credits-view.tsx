'use client';

import { useSuspenseQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, FileText, Gift, Plus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { Skeleton } from '@/components/ui/skeleton';
import { isFcfa, money } from '@/features/consultation/lib/money';
import { fcfa } from '@/features/consultation/lib/slot-format';
import { LABEL_CLASS, PRESS } from '@/features/consultation/lib/styles';
import { CreditsIllustration } from '@/features/credits/components/credits-illustration';
import { RechargeForm, RechargeSkeleton } from '@/features/credits/components/recharge-form';
import { CREDIT_ACTIONS, type CreditAction } from '@/features/credits/lib/actions';
import { SiteFooter } from '@/features/landing/components/site-footer';
import { SiteNav } from '@/features/landing/components/site-nav';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';
import type { RouterOutputs } from '@/trpc/types';

const DOUALA = 'Africa/Douala';
const CARD = 'rounded-3xl border border-fog-light bg-white';
/** Costs shown before « Voir les N actions ». */
const COSTS_SHOWN = 3;
const isAction = (a: string | null): a is CreditAction => a !== null && (CREDIT_ACTIONS as readonly string[]).includes(a);

/**
 * Mon espace → Mes crédits (#195, Paper `Crédits · 1 Mes crédits`): the
 * balance with « Recharger » (desktop: its page; mobile: a bottom sheet), what
 * each Outil IA costs, and the Registre.
 */
export function MyCreditsView(): ReactNode {
  const t = useTranslations('Credits.space');
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <SiteNav />
      <main className="min-h-screen bg-off-white px-4 pt-6 pb-48 sm:pb-24 lg:pt-14">
        <div className="mx-auto flex max-w-5xl flex-col gap-6 lg:gap-7">
          <div className="flex flex-col gap-2">
            <p className={cn(LABEL_CLASS, 'hidden text-slate sm:block')}>{t('eyebrow')}</p>
            <h1 className="font-heading text-h2 leading-11 font-extrabold tracking-tight text-ink lg:text-5xl lg:leading-13">{t('title')}</h1>
          </div>
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
            <div className="flex w-full flex-col gap-4 lg:w-100 lg:shrink-0 lg:gap-5">
              <QueryBoundary fallback={<Skeleton className="h-60 rounded-3xl" />}>
                <Balance />
              </QueryBoundary>
              <QueryBoundary fallback={<Skeleton className="h-16 rounded-3xl lg:h-64" />}>
                <Costs />
              </QueryBoundary>
            </div>
            <div className="min-w-0 flex-1">
              <QueryBoundary fallback={<Skeleton className="h-80 rounded-3xl" />}>
                <History />
              </QueryBoundary>
            </div>
          </div>
        </div>
      </main>
      {/* Mobile: « Recharger » above the tab bar opens the sheet. */}
      <div className="fixed inset-x-4 bottom-24 z-20 sm:hidden">
        <button type="button" onClick={() => setSheet(true)} className={cn('h-14 w-full rounded-full bg-rouge font-heading text-body font-bold text-white', PRESS)}>
          {t('buy')}
        </button>
      </div>
      <Drawer open={sheet} onOpenChange={setSheet} showSwipeHandle={true}>
        <DrawerContent className="overflow-y-auto rounded-t-3xl bg-white px-5 pt-2 sm:hidden" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
          <DrawerTitle className="sr-only">{t('buy')}</DrawerTitle>
          {sheet ? (
            <QueryBoundary fallback={<RechargeSkeleton variant="sheet" />}>
              <RechargeForm variant="sheet" />
            </QueryBoundary>
          ) : null}
        </DrawerContent>
      </Drawer>
      <SiteFooter />
    </>
  );
}

function Balance(): ReactNode {
  const t = useTranslations('Credits.space');
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.credits.balance.queryOptions());
  return (
    <section aria-labelledby="balance" className="relative flex flex-col gap-5 overflow-hidden rounded-3xl bg-navy-deep p-5 text-white lg:p-7">
      <div className="flex flex-col gap-1.5">
        <h2 id="balance" className={cn(LABEL_CLASS, 'text-ice-blue')}>
          {t('balanceLabel')}
        </h2>
        <p className="flex items-baseline gap-2.5">
          <span className="font-heading text-6xl leading-none font-extrabold tracking-tight lg:text-display">{data.balance}</span>
          <span className="font-heading text-body-lg font-bold lg:text-h4">{t('creditsWord', { count: data.balance })}</span>
        </p>
      </div>
      <p className="max-w-56 text-body-sm leading-5 text-fog lg:max-w-60">{t('balanceLead')}</p>
      <Link href="/mon-espace/credits/recharger" className={cn('hidden h-12 items-center justify-center rounded-full bg-rouge font-heading text-body font-bold text-white hover:bg-crimson sm:flex', PRESS)}>
        {t('buy')}
      </Link>
      <CreditsIllustration className="absolute top-4 right-4 size-24 lg:size-33" />
    </section>
  );
}

function Costs(): ReactNode {
  const t = useTranslations('Credits');
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.credits.offer.queryOptions());
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  // An action whose cost isn't set can't run: not shown to Clients.
  const costs = CREDIT_ACTIONS.flatMap((action) => {
    const row = data.costs.find((c) => c.action === action);
    return row ? [{ action, credits: row.credits }] : [];
  });
  const list = (rows: typeof costs) => (
    <ul className="flex flex-col">
      {rows.map((row, i) => (
        <li key={row.action} className={cn('flex items-center justify-between gap-3 py-3', i < rows.length - 1 && 'border-b border-fog-light')}>
          <span className="text-body-sm leading-5 text-ink lg:text-body">{t(`actions.${row.action}`)}</span>
          <span className="shrink-0 font-label text-body-sm font-bold text-ink">{t('space.costShort', { count: row.credits })}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      {/* Mobile: one row opening a sheet. */}
      <button type="button" onClick={() => setSheet(true)} className={cn(CARD, 'flex items-center justify-between px-5 py-4 text-left lg:hidden')}>
        <span className="font-heading text-body font-bold text-ink">{t('space.costsTitle')}</span>
        <ChevronRight aria-hidden={true} className="size-5 text-ink" />
      </button>
      <Drawer open={sheet} onOpenChange={setSheet} showSwipeHandle={true}>
        <DrawerContent className="rounded-t-3xl bg-white px-5 pt-2 pb-8 lg:hidden">
          <DrawerTitle className="pt-3 font-heading text-h4 font-bold text-ink">{t('space.costsTitle')}</DrawerTitle>
          <p className="pb-2 text-body-sm text-slate">{t('space.costsLead')}</p>
          {costs.length ? list(costs) : <p className="py-3 text-body-sm text-slate">{t('space.costsEmpty')}</p>}
        </DrawerContent>
      </Drawer>
      <section aria-labelledby="costs" className={cn(CARD, 'hidden flex-col px-6 pt-6 pb-3 lg:flex')}>
        <h2 id="costs" className="pb-1 font-heading text-body-lg font-bold text-ink">
          {t('space.costsTitle')}
        </h2>
        <p className="pb-2 text-body-sm leading-5 text-slate">{t('space.costsLead')}</p>
        {costs.length ? list(open ? costs : costs.slice(0, COSTS_SHOWN)) : <p className="py-3 text-body-sm text-slate">{t('space.costsEmpty')}</p>}
        {costs.length > COSTS_SHOWN ? (
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex items-center justify-between border-t border-fog-light py-3 font-label text-body-sm font-bold text-steel-blue">
            {open ? t('space.costsLess') : t('space.costsAll', { count: costs.length })}
            <ChevronDown aria-hidden={true} className={cn('size-4 transition-transform', open && 'rotate-180')} />
          </button>
        ) : null}
      </section>
    </>
  );
}

type Entry = RouterOutputs['credits']['history']['entries'][number];

/** Each kind's square: Utilisé (document), Remboursé (leaf arrow), Achat (navy +), Offerts (gift), Correction. */
function EntryMark({ entry }: { entry: Entry }): ReactNode {
  const box = 'flex size-10 shrink-0 items-center justify-center rounded-lg';
  if (entry.kind === 'SPEND') return <span aria-hidden={true} className={cn(box, 'border border-fog-light bg-off-white')}><FileText className="size-4.5 text-navy-deep" strokeWidth={2} /></span>;
  if (entry.kind === 'REFUND') return <span aria-hidden={true} className={cn(box, 'bg-leaf-tint')}><RotateCcw className="size-4.5 text-leaf" strokeWidth={2} /></span>;
  if (entry.kind === 'PURCHASE') return <span aria-hidden={true} className={cn(box, 'bg-navy-deep')}><Plus className="size-4.5 text-white" strokeWidth={2.4} /></span>;
  if (entry.kind === 'GIFT') return <span aria-hidden={true} className={cn(box, 'bg-blush')}><Gift className="size-4.5 text-rouge" strokeWidth={2} /></span>;
  return <span aria-hidden={true} className={cn(box, 'bg-ice-blue')}><SlidersHorizontal className="size-4.5 text-navy-deep" strokeWidth={2} /></span>;
}

function History(): ReactNode {
  const t = useTranslations('Credits');
  const format = useFormatter();
  const locale = useLocale();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.credits.history.queryOptions());
  const when = (date: Date) => format.dateTime(new Date(date), { dateStyle: 'medium', timeStyle: 'short', timeZone: DOUALA });

  const title = (entry: Entry) => {
    if (isAction(entry.action)) return t(`actions.${entry.action}`);
    if (entry.kind === 'PURCHASE') return t('space.packLine', { count: entry.delta });
    if (entry.kind === 'GIFT' && !entry.note) return t('space.welcome');
    return entry.note ?? t(`kinds.${entry.kind}`);
  };
  const detail = (entry: Entry): ReactNode => {
    if (entry.kind === 'REFUND') return `${t('space.refunded')} · ${when(entry.createdAt)}`;
    if (entry.kind === 'PURCHASE' && entry.purchase) {
      const p = entry.purchase;
      const paid = isFcfa(p.currency) ? fcfa(p.paid, locale) : money(p.paid, p.currency, locale);
      return (
        <>
          {[t('kinds.PURCHASE'), p.network === 'card' ? t('space.card') : p.networkName, paid].filter(Boolean).join(' · ')}
          {p.invoiceUrl ? (
            <>
              {' · '}
              <a href={p.invoiceUrl} target="_blank" rel="noopener" className="font-semibold text-steel-blue underline underline-offset-2">
                {t('space.invoice')}
              </a>
            </>
          ) : null}
        </>
      );
    }
    return `${t(`kinds.${entry.kind}`)} · ${when(entry.createdAt)}`;
  };

  return (
    <section aria-labelledby="history" className="flex flex-col gap-2 lg:gap-0">
      <h2 id="history" className={cn(LABEL_CLASS, 'px-1 text-slate lg:hidden')}>
        {t('space.historyTitle')}
      </h2>
      <div className={cn(CARD, 'flex flex-col px-4 pt-1 pb-1 lg:px-7 lg:pt-2 lg:pb-3')}>
        <div className="hidden items-center justify-between py-5 lg:flex">
          <p className="font-heading text-h4 font-bold text-ink">{t('space.historyTitle')}</p>
          <p className="text-body-sm text-slate">{t('space.historyLatest')}</p>
        </div>
        {data.entries.length === 0 ? (
          <p className="py-4 text-body-sm leading-5 text-slate">{t('space.historyEmpty')}</p>
        ) : (
          <ul aria-label={t('space.historyLabel')} className="flex flex-col">
            {data.entries.map((entry, i) => (
              <li key={entry.id} className={cn('flex items-center gap-4 py-3.5 lg:py-4', i > 0 && 'border-t border-fog-light', 'lg:border-t lg:border-fog-light')}>
                <span className="hidden lg:block">
                  <EntryMark entry={entry} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-body leading-5.5 font-semibold text-ink">{title(entry)}</span>
                  <span className="text-caption leading-4.5 text-slate lg:text-body-sm">{detail(entry)}</span>
                </div>
                <span className={cn('w-18 shrink-0 text-right font-heading text-body-lg font-extrabold tabular-nums', entry.delta > 0 ? 'text-leaf' : 'text-rouge')}>
                  {entry.delta > 0 ? '+' : '−'}
                  {Math.abs(entry.delta)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

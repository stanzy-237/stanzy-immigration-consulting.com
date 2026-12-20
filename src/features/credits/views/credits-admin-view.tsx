'use client';

import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
// The dashboard runs on admin.<site>: plain links to its short paths (see dashboard-host).
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent, type ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { fcfa } from '@/features/consultation/lib/slot-format';
import { LABEL_CLASS, PRESS } from '@/features/consultation/lib/styles';
import type { CreditAction } from '@/features/credits/lib/actions';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';
import type { RouterOutputs } from '@/trpc/types';

type Overview = RouterOutputs['credits']['admin']['overview'];
type Pack = Overview['packs'][number];

const CARD = 'flex flex-col gap-4 rounded-3xl border border-fog-light bg-white p-5 lg:p-6';
const INPUT = 'h-11 w-full rounded-xl border border-fog-light bg-white px-3 text-body text-ink tabular-nums focus-visible:border-steel-blue focus-visible:outline-none';
const BUTTON = cn('h-11 shrink-0 rounded-full bg-navy-deep px-5 font-heading text-body-sm font-bold text-white disabled:opacity-50', PRESS);

/** Reads a whole number from an input; null when empty or not one. */
const wholeNumber = (value: string): number | null => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);

/**
 * Tableau de bord → Facturation → Crédits (#195): each Action IA's cost, the
 * Paquets de crédits and the welcome credits. Nothing here has a default:
 * every number comes from the consultant (ADR 0009).
 */
export function CreditsAdminView(): ReactNode {
  const t = useTranslations('Credits.admin');
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 pb-10 md:gap-6">
      <div className="flex items-center gap-3 md:hidden">
        <Link href="/plus" aria-label={t('back')} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-fog-light bg-white text-navy-deep">
          <ChevronLeft aria-hidden={true} className="size-5" strokeWidth={2.4} />
        </Link>
        <h1 className="font-heading text-h4 leading-7 font-extrabold tracking-tight text-navy-deep">{t('title')}</h1>
      </div>
      <div className="flex flex-col gap-2 max-md:hidden">
        <p className={cn(LABEL_CLASS, 'text-steel-blue lg:hidden')}>{t('eyebrow')}</p>
        <h1 className="font-heading text-h2 leading-11 font-extrabold tracking-tight text-navy-deep lg:text-h1 lg:leading-14">{t('title')}</h1>
        <p className="hidden text-body leading-6 text-slate lg:block">{t('lead')}</p>
      </div>
      <QueryBoundary fallback={<Skeleton className="h-96 rounded-3xl" />}>
        <Settings />
      </QueryBoundary>
    </div>
  );
}

function useSaved() {
  const t = useTranslations('Credits.admin');
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return {
    onSuccess: async (): Promise<void> => {
      await queryClient.invalidateQueries({ queryKey: trpc.credits.admin.overview.queryKey() });
      toast.add({ title: t('saved'), type: 'success' });
    },
    onError: (): void => void toast.add({ title: t('error'), type: 'error' }),
  };
}

function Settings(): ReactNode {
  const t = useTranslations('Credits.admin');
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.credits.admin.overview.queryOptions());
  // Mobile: « Coûts » / « Paquets » (Paper `Tableau de bord · Crédits · Mobile`); desktop: both columns.
  const [tab, setTab] = useState<'costs' | 'packs'>('costs');
  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" className="flex rounded-full bg-fog-light p-1 md:hidden">
        {(['costs', 'packs'] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn('h-10 flex-1 rounded-full text-body-sm font-bold', tab === key ? 'bg-white text-navy-deep shadow-sm' : 'text-slate')}
          >
            {key === 'costs' ? t('tabCosts') : t('tabPacks')}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className={cn('min-w-0 flex-1', tab !== 'costs' && 'max-md:hidden')}>
          <Costs costs={data.costs} />
        </div>
        <div className={cn('flex w-full flex-col gap-6 lg:w-96 lg:shrink-0', tab !== 'packs' && 'max-md:hidden')}>
          <Welcome key={data.welcomeCredits} value={data.welcomeCredits} />
          <Packs packs={data.packs} />
        </div>
      </div>
    </div>
  );
}

function Welcome({ value }: { value: number }): ReactNode {
  const t = useTranslations('Credits.admin');
  const trpc = useTRPC();
  const [text, setText] = useState(String(value));
  const save = useMutation(trpc.credits.admin.saveSettings.mutationOptions(useSaved()));
  const n = wholeNumber(text);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (n !== null) save.mutate({ welcomeCredits: n });
  };
  return (
    <section aria-labelledby="welcome" className={CARD}>
      <div className="flex flex-col gap-1">
        <h2 id="welcome" className="font-heading text-h4 font-bold text-navy-deep">
          {t('welcomeTitle')}
        </h2>
        <p className="text-body-sm leading-5 text-slate">{t('welcomeLead')}</p>
      </div>
      <form onSubmit={submit} className="flex gap-3">
        <input aria-label={t('welcomeLabel')} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} className={INPUT} />
        <button type="submit" disabled={n === null || n === value || save.isPending} className={BUTTON}>
          {t('save')}
        </button>
      </form>
    </section>
  );
}

function Costs({ costs }: { costs: Overview['costs'] }): ReactNode {
  const t = useTranslations('Credits.admin');
  return (
    <section aria-labelledby="costs" className={CARD}>
      <div className="flex flex-col gap-1">
        <h2 id="costs" className="font-heading text-h4 font-bold text-navy-deep">
          {t('costsTitle')}
        </h2>
        <p className="text-body-sm leading-5 text-slate">{t('costsLead')}</p>
      </div>
      <ul className="flex flex-col divide-y divide-fog-light">
        {costs.map((cost) => (
          <CostRow key={`${cost.action}:${cost.credits}`} action={cost.action} credits={cost.credits} />
        ))}
      </ul>
    </section>
  );
}

function CostRow({ action, credits }: { action: CreditAction; credits: number | null }): ReactNode {
  const t = useTranslations('Credits');
  const trpc = useTRPC();
  const [text, setText] = useState(credits === null ? '' : String(credits));
  const save = useMutation(trpc.credits.admin.setCost.mutationOptions(useSaved()));
  const n = wholeNumber(text);
  const label = t(`actions.${action}`);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (n !== null) save.mutate({ action, credits: n });
  };
  return (
    <li>
      <form onSubmit={submit} className="flex items-center gap-3 py-3">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-sm leading-5 font-semibold text-ink">{label}</span>
          {credits === null ? <span className="text-caption font-semibold text-honey">{t('admin.notSetHint')}</span> : null}
        </span>
        <input aria-label={t('admin.creditsLabel', { action: label })} placeholder={t('admin.notSet')} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} className={cn(INPUT, 'w-24')} />
        <button type="submit" disabled={n === null || n === credits || save.isPending} className={BUTTON}>
          {t('admin.save')}
        </button>
      </form>
    </li>
  );
}

function Packs({ packs }: { packs: Pack[] }): ReactNode {
  const t = useTranslations('Credits.admin');
  const locale = useLocale();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <section aria-labelledby="packs" className={CARD}>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <h2 id="packs" className="font-heading text-h4 font-bold text-navy-deep">
            {t('packsTitle')}
          </h2>
          <button
            type="button"
            aria-expanded={editing === 'new'}
            onClick={() => setEditing(editing === 'new' ? null : 'new')}
            className="h-9 shrink-0 rounded-full border-2 border-navy-deep px-3.5 text-body-sm font-bold text-navy-deep"
          >
            {t('newShort')}
          </button>
        </div>
        <p className="text-body-sm leading-5 text-slate">{t('packsLead')}</p>
      </div>
      {editing === 'new' ? <PackForm key={packs.length} pack={null} onDone={() => setEditing(null)} /> : null}
      {packs.length === 0 ? <p className="text-body-sm text-slate">{t('packsEmpty')}</p> : null}
      <ul className="flex flex-col divide-y divide-fog-light border-t border-fog-light">
        {packs.map((pack) => (
          <li key={pack.id} className="flex flex-col gap-3 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-heading text-body font-bold text-ink">{t('packCount', { count: pack.credits })}</span>
                <span className="text-caption text-slate">{t('packSold', { price: fcfa(pack.price, locale), count: pack.sold })}</span>
              </div>
              <span className={cn('rounded-full px-2.5 py-1 text-caption font-bold', pack.active ? 'bg-leaf-tint text-leaf' : 'bg-fog-light text-slate')}>
                {pack.active ? t('packActive') : t('packOff')}
              </span>
              <button
                type="button"
                aria-expanded={editing === pack.id}
                onClick={() => setEditing(editing === pack.id ? null : pack.id)}
                className="text-body-sm font-bold text-ink underline underline-offset-2"
              >
                {editing === pack.id ? t('cancel') : t('edit')}
              </button>
            </div>
            {editing === pack.id ? (
              <PackForm key={`${pack.id}:${pack.credits}:${pack.price}:${pack.position}:${pack.active}`} pack={pack} onDone={() => setEditing(null)} />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PackForm({ pack, onDone }: { pack: Pack | null; onDone: () => void }): ReactNode {
  const t = useTranslations('Credits.admin');
  const trpc = useTRPC();
  const [credits, setCredits] = useState(pack ? String(pack.credits) : '');
  const [price, setPrice] = useState(pack ? String(pack.price) : '');
  const [position, setPosition] = useState(pack ? String(pack.position) : '0');
  const [active, setActive] = useState(pack?.active ?? true);
  const saved = useSaved();
  const save = useMutation(trpc.credits.admin.savePack.mutationOptions({ ...saved, onSuccess: async () => (await saved.onSuccess(), onDone()) }));
  const values = { credits: wholeNumber(credits), price: wholeNumber(price), position: wholeNumber(position) };
  const valid = values.credits !== null && values.credits > 0 && values.price !== null && values.price > 0 && values.position !== null;
  const changed = !pack || pack.credits !== values.credits || pack.price !== values.price || pack.position !== values.position || pack.active !== active;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!valid) return;
    save.mutate({ id: pack?.id, credits: values.credits!, price: values.price!, position: values.position!, active });
  };
  const field = 'flex flex-col gap-1 text-caption font-semibold text-slate';
  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 rounded-2xl bg-off-white p-4">
      <label className={field}>
        {t('packCredits')}
        <input inputMode="numeric" value={credits} onChange={(e) => setCredits(e.target.value)} className={INPUT} />
      </label>
      <label className={field}>
        {t('packPrice')}
        <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} className={INPUT} />
      </label>
      <label className={field}>
        {t('packPosition')}
        <input inputMode="numeric" value={position} onChange={(e) => setPosition(e.target.value)} className={INPUT} />
      </label>
      <label className="flex items-center gap-2 self-end pb-3 text-body-sm text-ink">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4 accent-navy-deep" />
        {active ? t('packActive') : t('packOff')}
      </label>
      <button type="submit" disabled={!valid || !changed || save.isPending} className={cn(BUTTON, 'col-span-2')}>
        {pack ? t('save') : t('add')}
      </button>
    </form>
  );
}

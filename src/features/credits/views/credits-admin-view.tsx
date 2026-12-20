'use client';

import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
// The dashboard runs on admin.<site>: plain links to its short paths (see dashboard-host).
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent, type ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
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
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.credits.admin.overview.queryOptions());
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <div className="flex flex-col gap-6">
        <Welcome key={data.welcomeCredits} value={data.welcomeCredits} />
        <Packs packs={data.packs} />
      </div>
      <Costs costs={data.costs} />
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
        <span className="min-w-0 flex-1 text-body-sm leading-5 text-ink">{label}</span>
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
  return (
    <section aria-labelledby="packs" className={CARD}>
      <div className="flex flex-col gap-1">
        <h2 id="packs" className="font-heading text-h4 font-bold text-navy-deep">
          {t('packsTitle')}
        </h2>
        <p className="text-body-sm leading-5 text-slate">{t('packsLead')}</p>
      </div>
      <div className={cn(LABEL_CLASS, 'grid grid-cols-12 gap-3 text-slate')}>
        <span className="col-span-3">{t('packCredits')}</span>
        <span className="col-span-4">{t('packPrice')}</span>
        <span className="col-span-2">{t('packPosition')}</span>
        <span className="col-span-3">{t('packActive')}</span>
      </div>
      {packs.length === 0 ? <p className="text-body-sm text-slate">{t('packsEmpty')}</p> : null}
      <ul className="flex flex-col gap-3">
        {packs.map((pack) => (
          <PackForm key={`${pack.id}:${pack.credits}:${pack.price}:${pack.position}:${pack.active}`} pack={pack} />
        ))}
      </ul>
      <div className="flex flex-col gap-2 border-t border-fog-light pt-4">
        <h3 className="font-heading text-body font-bold text-navy-deep">{t('newPack')}</h3>
        <PackForm key={packs.length} pack={null} />
      </div>
    </section>
  );
}

function PackForm({ pack }: { pack: Pack | null }): ReactNode {
  const t = useTranslations('Credits.admin');
  const trpc = useTRPC();
  const [credits, setCredits] = useState(pack ? String(pack.credits) : '');
  const [price, setPrice] = useState(pack ? String(pack.price) : '');
  const [position, setPosition] = useState(pack ? String(pack.position) : '0');
  const [active, setActive] = useState(pack?.active ?? true);
  const save = useMutation(trpc.credits.admin.savePack.mutationOptions(useSaved()));
  const values = { credits: wholeNumber(credits), price: wholeNumber(price), position: wholeNumber(position) };
  const valid = values.credits !== null && values.credits > 0 && values.price !== null && values.price > 0 && values.position !== null;
  const changed = !pack || pack.credits !== values.credits || pack.price !== values.price || pack.position !== values.position || pack.active !== active;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!valid) return;
    save.mutate({ id: pack?.id, credits: values.credits!, price: values.price!, position: values.position!, active });
  };
  const Row = pack ? 'li' : 'div';
  return (
    <Row>
      <form onSubmit={submit} className="grid grid-cols-12 items-center gap-3">
        <input aria-label={t('packCredits')} inputMode="numeric" value={credits} onChange={(e) => setCredits(e.target.value)} className={cn(INPUT, 'col-span-3')} />
        <input aria-label={t('packPrice')} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} className={cn(INPUT, 'col-span-4')} />
        <input aria-label={t('packPosition')} inputMode="numeric" value={position} onChange={(e) => setPosition(e.target.value)} className={cn(INPUT, 'col-span-2')} />
        <label className="col-span-3 flex items-center gap-2 text-body-sm text-ink">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4 accent-navy-deep" />
          {active ? t('packActive') : t('packOff')}
        </label>
        <button type="submit" disabled={!valid || !changed || save.isPending} className={cn(BUTTON, 'col-span-12')}>
          {pack ? t('save') : t('add')}
        </button>
      </form>
    </Row>
  );
}

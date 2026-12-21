'use client';

import { useSuspenseQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { useTRPC } from '@/trpc/client';

/** Paper: Recherche CNP · 1 Recherche gratuite (Fiche CNP) and 1b Fiche CNP · Mobile. */
export function CnpRecord({ code }: { code: string }): ReactNode {
  const trpc = useTRPC();
  const locale = useLocale() === 'en' ? 'en' : 'fr';
  const t = useTranslations('Cnp.record');
  const { data: record } = useSuspenseQuery(trpc.cnp.record.queryOptions({ code, locale }));
  // The official list opens the duties with « This group performs… : »; it reads as an intro, not a duty.
  const [intro, ...duties] = record.mainDuties.at(0)?.trim().endsWith(':') ? record.mainDuties : ['', ...record.mainDuties];

  return (
    <article className="flex flex-col gap-4 md:gap-3.5 md:rounded-2xl md:bg-white md:p-6 md:shadow-lg">
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="hidden font-heading text-h3 font-extrabold leading-8 text-rouge md:block">{record.code}</p>
        <span className="flex h-6 items-center rounded-md bg-ice-blue px-2.5 font-label text-caption font-bold text-navy-80">
          {t('teer', { teer: record.teer })}
        </span>
        {record.expressEntrySkilled ? (
          <span className="flex h-6 items-center rounded-md bg-leaf-tint px-2.5 font-label text-caption font-bold text-leaf">
            {t('expressEntry')}
          </span>
        ) : (
          <span className="flex h-6 items-center rounded-md bg-off-white px-2.5 font-label text-caption font-bold text-slate">
            {t('notExpressEntry')}
          </span>
        )}
      </div>

      <h1 className="font-heading text-2xl font-extrabold leading-tight tracking-tight text-ink md:text-h4 md:font-bold">
        {record.title}
      </h1>

      <section aria-labelledby="cnp-duties" className="flex flex-col gap-2.5 rounded-xl bg-white p-4 md:gap-2 md:rounded-none md:bg-transparent md:p-0">
        <h2 id="cnp-duties" className="font-label text-caption font-bold uppercase tracking-wide text-slate">
          {t('duties')}
        </h2>
        {intro && <p className="text-body-sm text-slate">{intro}</p>}
        <ul className="flex flex-col gap-2">
          {duties.map((duty) => (
            <li key={duty} className="flex gap-2.5 text-body-sm text-ink">
              <span aria-hidden={true} className="mt-2 size-1.5 shrink-0 rounded-full bg-rouge" />
              <span>{duty}</span>
            </li>
          ))}
        </ul>
      </section>

      {record.examples.length > 0 && (
        <section aria-labelledby="cnp-examples" className="flex flex-col gap-1.5 rounded-xl bg-white p-4 md:rounded-lg md:bg-off-white md:p-3.5">
          <h2 id="cnp-examples" className="font-label text-body-sm font-bold text-ink">
            {t('examples')}
          </h2>
          <p className="text-sm text-slate">{record.examples.join(' · ')}</p>
        </section>
      )}

      <p className="font-label text-sm font-bold text-navy-deep">
        <a href={record.officialUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
          {t('official')}
          <ArrowUpRight aria-hidden={true} className="size-3.5" />
        </a>
        <span className="font-medium text-slate"> · {record.version}</span>
      </p>
    </article>
  );
}

/** The record's shape while it loads. */
export function CnpRecordSkeleton(): ReactNode {
  const t = useTranslations('Cnp.record');
  return (
    <div role="status" className="flex flex-col gap-4 md:rounded-2xl md:bg-white md:p-6 md:shadow-lg">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton aria-hidden={true} className="h-8 w-48" />
      <Skeleton aria-hidden={true} className="h-7 w-full" />
      <Skeleton aria-hidden={true} className="h-4 w-40" />
      {[0, 1, 2, 3].map((line) => (
        <Skeleton key={line} aria-hidden={true} className="h-4 w-full" />
      ))}
    </div>
  );
}

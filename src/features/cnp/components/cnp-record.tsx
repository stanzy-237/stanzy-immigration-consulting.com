'use client';

import { Tabs } from '@base-ui/react/tabs';
import { useSuspenseQuery } from '@tanstack/react-query';
import { ArrowUpRight, Check, Hammer, Leaf, Minus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type ReactNode, type UIEvent } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { CNP_CATEGORIES_SOURCE, cnpCategories, FST_SOURCE, isFstTrade, type CnpCategory } from '@/features/cnp/lib/cnp-programs';
import { cnpNewThreadPath } from '@/features/cnp/lib/cnp-thread';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';

import type { CnpRecord as CnpRecordData } from '@/features/cnp/server/cnp-router';

/** Desktop shows this many duties before « Voir les N autres tâches ». */
const DUTIES_SHOWN = 4;
/** Entrée express counts work in FEER 0 to 3. */
const LAST_SKILLED_FEER = 3;

type TabKey = 'duties' | 'requirements' | 'examples' | 'exclusions';
type RecordTab = { key: TabKey; label: string; count?: number; items: string[] };

/**
 * Paper: Recherche CNP · 1 Recherche gratuite · Desktop (Fiche CNP, compact) and 1b Fiche CNP · Mobile.
 * One screen, no long scroll: a navy band (code, title, FEER gauge), then tabs.
 */
export function CnpRecord({ code }: { code: string }): ReactNode {
  const trpc = useTRPC();
  const locale = useLocale() === 'en' ? 'en' : 'fr';
  const t = useTranslations('Cnp.record');
  const { data: record } = useSuspenseQuery(trpc.cnp.record.queryOptions({ code, locale }));
  // The official list opens the duties with « This group performs… : »; it reads as an intro, not a duty.
  const [intro, ...duties] = record.mainDuties.at(0)?.trim().endsWith(':') ? record.mainDuties : ['', ...record.mainDuties];

  const tabs: RecordTab[] = (
    [
      { key: 'duties', label: t('tabs.duties'), count: duties.length, items: duties },
      { key: 'requirements', label: t('tabs.requirements'), items: record.employmentRequirements },
      { key: 'examples', label: t('tabs.examples'), count: record.examples.length, items: record.examples },
      { key: 'exclusions', label: t('tabs.exclusions'), items: record.exclusions },
    ] satisfies RecordTab[]
  ).filter((tab: RecordTab): boolean => tab.items.length > 0);

  return (
    <article className="flex flex-col gap-4 md:gap-0 md:overflow-hidden md:rounded-2xl md:bg-white md:shadow-lg">
      <Band record={record} />

      <p
        className={cn(
          'hidden min-h-11 items-center gap-2.5 px-5.5 py-2 text-sm md:flex',
          record.expressEntrySkilled ? 'bg-leaf-tint text-leaf' : 'bg-off-white text-slate',
        )}
      >
        <EligibilityIcon eligible={record.expressEntrySkilled} />
        <span>
          <span className="font-bold">{t(record.expressEntrySkilled ? 'expressEntry' : 'notExpressEntry')}</span>
          {' · '}
          {t(record.expressEntrySkilled ? 'eligibleNote' : 'notEligibleNote')}
        </span>
      </p>

      <Tabs.Root defaultValue={tabs[0]?.key} className="flex flex-col gap-3.5 md:p-5.5">
        <Tabs.List
          aria-label={t('tabs.label')}
          className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:w-fit md:gap-0.5 md:rounded-full md:bg-ice-blue md:p-0.75"
        >
          {tabs.map(
            (tab: RecordTab): ReactNode => (
              <Tabs.Tab
                key={tab.key}
                value={tab.key}
                className={cn(
                  'group flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-fog bg-white px-3 text-sm font-bold whitespace-nowrap text-navy-80 transition-colors',
                  'data-active:border-navy-deep data-active:bg-navy-deep data-active:text-white',
                  'md:border-transparent md:bg-transparent md:px-3.5 md:text-slate md:data-active:border-transparent md:data-active:bg-white md:data-active:text-navy-deep md:data-active:shadow-sm',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-deep',
                )}
              >
                {tab.label}
                {tab.count ? (
                  <span className="text-caption text-slate-mute group-data-active:text-rose md:group-data-active:text-rouge">{tab.count}</span>
                ) : null}
              </Tabs.Tab>
            ),
          )}
        </Tabs.List>

        <Tabs.Panel value="duties" className="flex flex-col gap-2.5 outline-none">
          {intro ? <p className="text-sm text-slate">{intro}</p> : null}
          <Duties duties={duties} />
        </Tabs.Panel>
        <Tabs.Panel value="requirements" className="outline-none">
          <Bullets items={record.employmentRequirements} />
        </Tabs.Panel>
        <Tabs.Panel value="examples" className="outline-none">
          <ul className="flex flex-wrap gap-1.5">
            {record.examples.map(
              (example: string): ReactNode => (
                <li key={example} className="rounded-full border border-fog bg-white px-3 py-1 text-sm text-ink">
                  {example}
                </li>
              ),
            )}
          </ul>
        </Tabs.Panel>
        <Tabs.Panel value="exclusions" className="outline-none">
          <Bullets items={record.exclusions} />
        </Tabs.Panel>
      </Tabs.Root>

      <Programs code={record.code} locale={locale} />

      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 md:border-t md:border-fog md:px-5.5 md:py-3.5">
        <div className="flex flex-col gap-1">
          <a
            href={record.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-navy-deep underline-offset-2 hover:underline"
          >
            {t('official')}
            <ArrowUpRight aria-hidden={true} className="size-3.5" />
          </a>
          <p className="text-caption text-slate-mute">{t('source', { version: record.version })}</p>
        </div>
        {/* Computer: « Rédiger mes tâches », into the signed-in Fil CNP (Paper: 1 Recherche gratuite · Pied). */}
        <Link
          href={cnpNewThreadPath(record.code)}
          prefetch={false}
          rel="nofollow"
          className="inline-flex h-11 items-center rounded-full bg-rouge px-4.5 text-sm font-bold text-white hover:bg-crimson max-md:hidden"
        >
          {t('write')}
        </Link>
      </footer>

      {/* Phone: « C'est votre poste ? » (Paper: 1b Fiche CNP · Mobile, Barre du bas). */}
      <div className="flex flex-col gap-2 border-t border-fog-light pt-3 md:hidden">
        <p className="font-label text-sm font-bold text-ink">{t('yourJob')}</p>
        <Link
          href={cnpNewThreadPath(record.code)}
          prefetch={false}
          rel="nofollow"
          className="flex h-12 items-center justify-center rounded-full bg-rouge text-base font-bold text-white"
        >
          {t('writeMobile')}
        </Link>
        <p className="text-center text-caption text-slate-mute">{t('writeHint')}</p>
      </div>
    </article>
  );
}

/**
 * Paper: 1b Fiche CNP · Mobile, « Tirages par catégorie ». The category-based draws whose
 * IRCC list holds this code, and the FST when it is a skilled trade. Nothing when neither.
 */
function Programs({ code, locale }: { code: string; locale: 'fr' | 'en' }): ReactNode {
  const t = useTranslations('Cnp.record.programs');
  const categories: CnpCategory[] = cnpCategories(code);
  const fst: boolean = isFstTrade(code);
  if (categories.length === 0 && !fst) return null;

  return (
    <section aria-label={t('label')} className="md:px-5.5 md:pb-5.5">
      <ul className="flex flex-col divide-y divide-fog-light rounded-xl border border-fog-light bg-white">
        {categories.length > 0 && (
          <ProgramRow
            icon={<Leaf aria-hidden={true} className="size-4.5" />}
            title={t('categories')}
            href={CNP_CATEGORIES_SOURCE[locale]}
            source={t('source')}
          >
            <span className="text-sm text-ink">
              {categories.map((category: CnpCategory): string => t(`names.${category}`)).join(' · ')}
            </span>
            <span className="text-caption text-slate">{t('categoriesNote')}</span>
          </ProgramRow>
        )}
        {fst && (
          <ProgramRow
            icon={<Hammer aria-hidden={true} className="size-4.5" />}
            title={t('fst')}
            href={FST_SOURCE[locale]}
            source={t('source')}
          >
            <span className="text-sm text-ink">{t('fstNote')}</span>
          </ProgramRow>
        )}
      </ul>
    </section>
  );
}

function ProgramRow({
  icon,
  title,
  href,
  source,
  children,
}: {
  icon: ReactNode;
  title: string;
  href: string;
  source: string;
  children: ReactNode;
}): ReactNode {
  return (
    <li className="flex items-start gap-3 p-3.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blush text-rouge">{icon}</span>
      <span className="flex grow basis-0 flex-col gap-0.5">
        <span className="text-sm font-bold text-navy-deep">{title}</span>
        {children}
      </span>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 items-center gap-1 text-caption font-bold text-navy-80 underline-offset-2 hover:underline"
      >
        {source}
        <ArrowUpRight aria-hidden={true} className="size-3" />
      </a>
    </li>
  );
}

function EligibilityIcon({ eligible }: { eligible: boolean }): ReactNode {
  return eligible ? (
    <Check aria-hidden={true} className="size-4 shrink-0" strokeWidth={3} />
  ) : (
    <Minus aria-hidden={true} className="size-4 shrink-0" strokeWidth={3} />
  );
}

/** The navy band: code, title (the page's H1) and the FEER gauge. */
function Band({ record }: { record: CnpRecordData }): ReactNode {
  const t = useTranslations('Cnp.record');
  return (
    <header className="flex flex-col gap-3 rounded-2xl bg-navy-deep p-4.5 md:rounded-none md:p-5.5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <p className="font-label text-label font-bold text-rose">CNP 2021</p>
          <p className="font-heading text-h2 leading-none font-extrabold tracking-tight text-white">{record.code}</p>
        </div>
        <FeerGauge teer={record.teer} />
      </div>
      <h1 className="font-heading text-lg leading-snug font-bold text-balance text-white">{record.title}</h1>
      <p
        className={cn(
          'flex min-h-8 items-center gap-2 self-start rounded-full px-3 py-1 text-sm font-bold md:hidden',
          record.expressEntrySkilled ? 'bg-leaf-tint text-leaf' : 'bg-off-white text-slate',
        )}
      >
        <EligibilityIcon eligible={record.expressEntrySkilled} />
        {t(record.expressEntrySkilled ? 'expressEntry' : 'notExpressEntry')}
      </p>
    </header>
  );
}

const BAR_HEIGHTS = ['h-6', 'h-5', 'h-4.5', 'h-3.5', 'h-3', 'h-2'] as const;

/** FEER 0 to 5 as six bars: green up to 3 (Entrée express), the code's own level in white. */
function FeerGauge({ teer, className }: { teer: number; className?: string }): ReactNode {
  const t = useTranslations('Cnp.record');
  return (
    <div
      role="img"
      aria-label={t('feerScale', { teer })}
      className={cn('flex shrink-0 flex-col items-center gap-1.5 rounded-xl bg-navy-80 px-3.5 py-2.5', className)}
    >
      <div className="flex items-end gap-0.75">
        {BAR_HEIGHTS.map(
          (height: string, level: number): ReactNode => (
            <span
              key={height}
              className={cn('w-2 rounded-sm', height, level === teer ? 'bg-white' : level <= LAST_SKILLED_FEER ? 'bg-leaf' : 'bg-slate')}
            />
          ),
        )}
      </div>
      <p className="text-caption font-extrabold whitespace-nowrap text-white">{t('feer', { teer })}</p>
    </div>
  );
}

/** Desktop: the first four in a 2×2 grid, clamped to four lines; the rest and the full text on demand. Phones: cards to swipe, with dots. */
function Duties({ duties }: { duties: string[] }): ReactNode {
  const t = useTranslations('Cnp.record');
  const [all, setAll] = useState<boolean>(false);
  const [card, setCard] = useState<number>(0);
  const total: number = duties.length;
  const number = (index: number): string => String(index + 1).padStart(2, '0');

  const onScroll = (event: UIEvent<HTMLOListElement>): void => {
    const list: HTMLOListElement = event.currentTarget;
    const first = list.firstElementChild as HTMLElement | null;
    if (!first) return;
    setCard(Math.round(list.scrollLeft / (first.offsetWidth + 10)));
  };

  return (
    <>
      {/* Phones */}
      <ol onScroll={onScroll} className="scrollbar-none -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4 md:hidden">
        {duties.map(
          (duty: string, index: number): ReactNode => (
            <li
              key={duty}
              className="flex w-72 shrink-0 snap-start flex-col gap-2 rounded-2xl border border-fog bg-white p-4"
            >
              <p className="font-heading text-sm font-extrabold whitespace-nowrap text-rouge">
                <span aria-hidden={true}>
                  {number(index)} / {String(total).padStart(2, '0')}
                </span>
                <span className="sr-only">{t('dutyOf', { index: index + 1, total })}</span>
              </p>
              <p className={cn('text-sm text-ink', !all && 'line-clamp-6')}>{duty}</p>
            </li>
          ),
        )}
      </ol>
      {total > 1 ? (
        <div aria-hidden={true} className="flex gap-1 md:hidden">
          {duties.map(
            (duty: string, index: number): ReactNode => (
              <span key={duty} className={cn('h-1.5 rounded-full transition-all', index === card ? 'w-4 bg-rouge' : 'w-1.5 bg-fog')} />
            ),
          )}
        </div>
      ) : null}

      <button
        type="button"
        aria-expanded={all}
        onClick={(): void => setAll((open: boolean): boolean => !open)}
        className="cursor-pointer self-start text-sm font-bold text-rouge hover:underline md:hidden"
      >
        {all ? t('fewerDuties') : t('fullDuties')}
      </button>

      {/* Desktop */}
      <ol className="hidden grid-cols-2 gap-2.5 md:grid">
        {(all ? duties : duties.slice(0, DUTIES_SHOWN)).map(
          (duty: string, index: number): ReactNode => (
            <li key={duty} className="flex flex-col gap-1.5 rounded-xl bg-off-white p-3.5">
              <span aria-hidden={true} className="font-heading text-sm font-extrabold text-rouge">
                {number(index)}
              </span>
              <span className={cn('text-sm text-ink', !all && 'line-clamp-4')}>{duty}</span>
            </li>
          ),
        )}
      </ol>
      {total > 0 ? (
        <button
          type="button"
          aria-expanded={all}
          onClick={(): void => setAll((open: boolean): boolean => !open)}
          className="hidden cursor-pointer self-start text-sm font-bold text-rouge hover:underline md:block"
        >
          {all ? t('fewerDuties') : total > DUTIES_SHOWN ? t('moreDuties', { count: total - DUTIES_SHOWN }) : t('fullDuties')}
        </button>
      ) : null}
    </>
  );
}

function Bullets({ items }: { items: string[] }): ReactNode {
  return (
    <ul className="flex flex-col gap-2">
      {items.map(
        (item: string): ReactNode => (
          <li key={item} className="flex gap-2.5 text-sm text-ink">
            <span aria-hidden={true} className="mt-2 size-1.5 shrink-0 rounded-full bg-rouge" />
            <span>{item}</span>
          </li>
        ),
      )}
    </ul>
  );
}

/** The record's shape while it loads. */
export function CnpRecordSkeleton(): ReactNode {
  const t = useTranslations('Cnp.record');
  return (
    <div role="status" className="flex flex-col gap-4 md:overflow-hidden md:rounded-2xl md:bg-white md:shadow-lg">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton aria-hidden={true} className="h-36 w-full rounded-2xl md:h-24 md:rounded-none" />
      <div className="flex flex-col gap-3 md:p-5.5">
        <Skeleton aria-hidden={true} className="h-8 w-72 rounded-full" />
        <div className="grid gap-2.5 md:grid-cols-2">
          {[0, 1, 2, 3].map(
            (line: number): ReactNode => (
              <Skeleton key={line} aria-hidden={true} className="h-24 w-full rounded-xl" />
            ),
          )}
        </div>
      </div>
    </div>
  );
}

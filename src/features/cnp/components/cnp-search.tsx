'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, Search, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useState, type ReactNode } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { useAddressQuery } from '@/features/cnp/hooks/use-address-query';
import type { CnpSearchResult } from '@/features/cnp/server/cnp-router';
import { Link } from '@/i18n/navigation';
import { useTRPC } from '@/trpc/client';

/** Waits this long after the last key before searching. */
const DEBOUNCE_MS = 200;
/** A CNP minor group is the code's first three digits. */
const NEIGHBOUR_PREFIX = 3;

/**
 * The search field and its results (Paper: Recherche CNP · 1 Recherche
 * gratuite, Desktop and Mobile). Searches as the visitor types, with no AI.
 * Each result opens the code's own page; `selected` is the one shown there.
 * The query lives in the address, read after the first paint so the page
 * stays static. `children` (the record) sits beside the results on a
 * computer; on a phone a record page shows the record alone.
 */
export function CnpSearch({ selected, children }: { selected?: string; children?: ReactNode }): ReactNode {
  const t = useTranslations('Cnp.search');
  const trpc = useTRPC();
  const locale = useLocale() === 'en' ? 'en' : 'fr';
  const inputId = useId();
  // What the field shows: the address's query until the visitor types.
  const [debounced, setAddressQuery] = useAddressQuery();
  const [draft, setDraft] = useState<string | null>(null);
  const query = draft ?? debounced;

  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(() => setAddressQuery(draft.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft, setAddressQuery]);

  // A code page reached with no query lists its minor group (« 331 ») so the column isn't empty.
  const group: string | null = !debounced && selected ? selected.slice(0, NEIGHBOUR_PREFIX) : null;
  const searched: string = debounced || group || '';
  const search = useQuery({
    ...trpc.cnp.search.queryOptions({ query: searched, locale }),
    enabled: searched.length > 0,
    placeholderData: keepPreviousData,
  });
  const results = searched ? search.data : undefined;

  return (
    <div className="flex flex-col gap-3.5 md:gap-6">
      <div className={`items-center gap-2.5 ${selected ? 'hidden md:flex' : 'flex'}`}>
        <div className="flex h-11 grow items-center gap-2 rounded-lg border-2 border-navy-deep bg-white px-3 md:h-14 md:gap-3 md:rounded-xl md:px-4.5">
          <Search aria-hidden={true} className="size-4.5 shrink-0 text-navy-deep md:size-5" strokeWidth={2.2} />
          <label htmlFor={inputId} className="sr-only">
            {t('label')}
          </label>
          <input
            id={inputId}
            type="search"
            value={query}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t('placeholder')}
            maxLength={80}
            autoComplete="off"
            enterKeyHint="search"
            className="min-w-0 grow bg-transparent text-base text-ink outline-none placeholder:text-slate-mute md:text-lg [&::-webkit-search-cancel-button]:hidden"
          />
          {results && !group && (
            <span aria-live="polite" className="hidden shrink-0 text-sm text-slate md:inline">
              {t('count', { count: results.length })}
            </span>
          )}
          {query && (
            <button type="button" onClick={() => setDraft('')} aria-label={t('clear')} className="shrink-0 md:hidden">
              <X aria-hidden={true} className="size-4 rounded-full bg-fog p-0.5 text-white" strokeWidth={3} />
            </button>
          )}
        </div>
        {query && (
          <button type="button" onClick={() => setDraft('')} className="font-label text-base font-bold text-rouge md:hidden">
            {t('cancel')}
          </button>
        )}
      </div>

      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <div className={`flex-col gap-3.5 md:flex md:w-130 md:shrink-0 ${selected ? 'hidden' : 'flex'}`}>
          {searched && search.isPending && <CnpResultsSkeleton />}
          {results && results.length === 0 && !group && <p className="text-body-sm text-slate">{t('empty', { query: debounced })}</p>}
          {results && results.length > 0 && (
            <>
          {group ? (
            <p className="font-label text-caption font-bold uppercase tracking-wide text-slate">{t('group', { group })}</p>
          ) : (
            <p className="font-label text-caption font-bold uppercase tracking-wide text-slate md:hidden">
              {t('codes', { count: results.length })}
            </p>
          )}
          <ul className="flex flex-col overflow-clip rounded-xl bg-white md:gap-2 md:overflow-visible md:rounded-none md:bg-transparent">
            {results.map((result) => (
              <li key={result.code} className="border-t border-fog-light first:border-t-0 md:border-t-0">
                <ResultRow result={result} query={debounced} selected={result.code === selected} />
              </li>
            ))}
          </ul>
            </>
          )}
        </div>
        {children && <div className="md:grow">{children}</div>}
      </div>
    </div>
  );
}

function ResultRow({ result, query, selected }: { result: CnpSearchResult; query: string; selected: boolean }): ReactNode {
  const t = useTranslations('Cnp.search');
  return (
    <Link
      href={query ? `/outils/cnp/${result.code}?q=${encodeURIComponent(query)}` : `/outils/cnp/${result.code}`}
      aria-current={selected ? 'page' : undefined}
      className={`flex items-center gap-3 p-3.5 transition-colors md:items-start md:gap-3.5 md:rounded-xl md:border md:px-4 ${
        selected ? 'md:border-navy-deep md:bg-white' : 'md:border-fog-light md:hover:border-fog md:hover:bg-white'
      }`}
    >
      <span className="w-14 shrink-0 font-label text-base font-extrabold text-navy-deep md:w-16">{result.code}</span>
      <span className="flex grow basis-0 flex-col gap-0.5 md:gap-1.5">
        <span className="text-body-sm font-semibold text-ink">{result.title}</span>
        {result.matched && <span className="text-caption text-slate">{t('matched', { title: result.matched })}</span>}
        <span className="text-caption text-slate md:flex md:h-5.5 md:w-fit md:items-center md:rounded-full md:bg-ice-blue md:px-2 md:font-label md:text-label md:font-bold md:text-navy-80">
          {t('teer', { teer: result.teer })}
        </span>
      </span>
      <ChevronRight aria-hidden={true} className="size-4 shrink-0 text-slate-mute md:hidden" />
    </Link>
  );
}

function CnpResultsSkeleton(): ReactNode {
  const t = useTranslations('Cnp.search');
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">{t('loading')}</span>
      {[0, 1, 2, 3].map((row) => (
        <Skeleton key={row} aria-hidden={true} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  );
}

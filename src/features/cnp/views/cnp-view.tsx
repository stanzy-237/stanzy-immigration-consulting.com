import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { CnpRecord, CnpRecordSkeleton } from '@/features/cnp/components/cnp-record';
import { CnpRecordBar } from '@/features/cnp/components/cnp-record-bar';
import { CnpSearch } from '@/features/cnp/components/cnp-search';
import { SiteFooter } from '@/features/landing/components/site-footer';
import { SiteNav } from '@/features/landing/components/site-nav';
import { ToolAnswers } from '@/features/shared/components/tool-answers';

/**
 * The free Recherche CNP (#197). `/outils/cnp` is the search; `/outils/cnp/<code>`
 * is one code's page: on a computer the results and the record side by side,
 * on a phone the record alone, its H1 being the code's title.
 */
export function CnpView({ code }: { code?: string }): ReactNode {
  const t = useTranslations('Cnp');
  const Title = code ? 'p' : 'h1';

  return (
    <>
      <SiteNav />
      <main className="bg-off-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pt-6 pb-14 sm:px-8 md:pt-10">
          {code && <CnpRecordBar code={code} />}
          <header className={`flex-col gap-2 ${code ? 'hidden md:flex' : 'flex'}`}>
            <p className="font-label text-caption font-bold uppercase tracking-wide text-slate">{t('eyebrow')}</p>
            <Title className="font-heading text-3xl font-extrabold tracking-tight text-ink md:text-h2">{t('title')}</Title>
            <p className="text-body text-slate">{t('lead')}</p>
          </header>
          <CnpSearch selected={code}>
            {code && (
              <QueryBoundary fallback={<CnpRecordSkeleton />}>
                <CnpRecord code={code} />
              </QueryBoundary>
            )}
          </CnpSearch>
        </div>
        <ToolAnswers tool="cnp" />
      </main>
      <SiteFooter />
    </>
  );
}

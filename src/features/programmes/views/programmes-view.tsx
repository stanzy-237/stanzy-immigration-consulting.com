import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ConsultationCta } from '@/features/landing/components/consultation-cta';
import { SiteFooter } from '@/features/landing/components/site-footer';
import { SiteNav } from '@/features/landing/components/site-nav';
import { OfficialSources } from '@/features/programmes/components/official-sources';
import { ProgrammeDoors } from '@/features/shared/components/programme-doors';
import { ProgrammeHero } from '@/features/programmes/components/programme-hero';
import { COMMUNITIES_SOURCE } from '@/features/programmes/data/programmes';

/** `/programmes`: every Programme Stanzy covers, one door each (ADR 0008). */
export function ProgrammesView(): ReactNode {
  const t = useTranslations('Programmes.Hub');
  const tCommon = useTranslations('Programmes.Common');
  const lang = useLocale() === 'en' ? 'en' : 'fr';
  return (
    <>
      <SiteNav />
      <main>
        <ProgrammeHero eyebrow={t('eyebrow')} title={t('title')} lead={t('lead')} />
        <section aria-label={t('title')} className="bg-white px-5 pb-14 md:px-7">
          <div className="mx-auto max-w-6xl">
            <ProgrammeDoors />
          </div>
        </section>
        <OfficialSources title={tCommon('sourcesTitle')} sources={[COMMUNITIES_SOURCE]} lang={lang} />
        <ConsultationCta />
      </main>
      <SiteFooter />
    </>
  );
}

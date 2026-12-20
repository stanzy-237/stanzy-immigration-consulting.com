import { AlertCircle, CheckCircle2, MapPin } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ConsultationCta } from '@/features/landing/components/consultation-cta';
import { SiteFooter } from '@/features/landing/components/site-footer';
import { SiteNav } from '@/features/landing/components/site-nav';
import { OfficialSources } from '@/features/programmes/components/official-sources';
import { ProgrammeHero } from '@/features/programmes/components/programme-hero';
import {
  COMMUNITIES,
  CONDITION_COUNT,
  PROGRAMME_SOURCES,
  type CommunityProgramme,
} from '@/features/programmes/data/programmes';

/**
 * `/programmes/communautes-rurales` and `/programmes/communautes-francophones`:
 * what the Programme asks, as IRCC states it, its participating communities,
 * and the way to a Consultation. Every fact is from the sources listed at the foot.
 */
export function CommunityProgrammeView({ programme }: { programme: CommunityProgramme }): ReactNode {
  const t = useTranslations(`Programmes.${programme}`);
  const tCommon = useTranslations('Programmes.Common');
  const lang = useLocale() === 'en' ? 'en' : 'fr';
  const conditions = Array.from({ length: CONDITION_COUNT[programme] }, (_, i) => t(`condition${i + 1}`));

  return (
    <>
      <SiteNav />
      <main>
        <ProgrammeHero eyebrow={t('eyebrow')} title={t('title')} lead={t('lead')} />

        {t.has('notice') ? (
          <section aria-label={t('noticeTitle')} className="bg-white px-5 pb-10 md:px-7">
            <div className="mx-auto flex max-w-4xl gap-4 rounded-2xl border border-rose bg-blush p-5 md:p-6">
              <AlertCircle aria-hidden={true} className="mt-0.5 size-5 shrink-0 text-rouge" />
              <div>
                <p className="font-heading text-base font-bold text-navy-deep">{t('noticeTitle')}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate">{t('notice')}</p>
              </div>
            </div>
          </section>
        ) : null}

        <section aria-labelledby="programme-conditions" className="bg-off-white px-5 py-12 md:px-7 md:py-16">
          <div className="mx-auto max-w-4xl">
            <h2 id="programme-conditions" className="font-heading text-2xl font-bold text-navy-deep md:text-3xl">
              {t('conditionsTitle')}
            </h2>
            <ul className="mt-6 flex flex-col gap-3">
              {conditions.map((condition) => (
                <li key={condition} className="flex gap-3 rounded-xl bg-white p-4 text-base leading-relaxed text-ink">
                  <CheckCircle2 aria-hidden={true} className="mt-0.5 size-5 shrink-0 text-rouge" />
                  {condition}
                </li>
              ))}
            </ul>
            {t.has('detail') ? <p className="mt-5 text-sm leading-relaxed text-slate">{t('detail')}</p> : null}
          </div>
        </section>

        <section aria-labelledby="programme-communities" className="bg-white px-5 py-12 md:px-7 md:py-16">
          <div className="mx-auto max-w-4xl">
            <h2 id="programme-communities" className="font-heading text-2xl font-bold text-navy-deep md:text-3xl">
              {t('communitiesTitle', { count: COMMUNITIES[programme].length })}
            </h2>
            <ul className="mt-6 grid gap-2 sm:grid-cols-2">
              {COMMUNITIES[programme].map((community) => (
                <li key={community.name} className="flex items-center gap-2 rounded-lg border border-fog px-4 py-3 text-sm text-ink">
                  <MapPin aria-hidden={true} className="size-4 shrink-0 text-steel-blue" />
                  <span className="font-medium">{community.name}</span>
                  <span className="text-slate-mute">{community.province}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <OfficialSources title={tCommon('sourcesTitle')} sources={PROGRAMME_SOURCES[programme]} lang={lang} />
        <ConsultationCta />
      </main>
      <SiteFooter />
    </>
  );
}

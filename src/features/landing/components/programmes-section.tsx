import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ProgrammeDoors } from '@/features/shared/components/programme-doors';

/** The home page's three doors: Entrée Express, Communautés rurales, Communautés francophones (ADR 0008). */
export function ProgrammesSection(): ReactNode {
  const t = useTranslations('Programmes.Home');
  return (
    <section aria-labelledby="home-programmes" className="bg-off-white px-5 py-14 md:px-7 md:py-20">
      <div className="mx-auto max-w-7xl">
        <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest text-rouge uppercase">
          <span aria-hidden={true} className="h-1 w-4 shrink-0 rounded-full bg-rouge" />
          {t('eyebrow')}
        </p>
        <h2 id="home-programmes" className="mt-3 font-heading text-3xl font-bold tracking-tight text-navy-deep md:text-4xl">
          {t('title')}
        </h2>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate">{t('lead')}</p>
        <div className="mt-8">
          <ProgrammeDoors headingLevel="h3" />
        </div>
      </div>
    </section>
  );
}

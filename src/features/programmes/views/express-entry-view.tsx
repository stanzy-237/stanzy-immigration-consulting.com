import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ConsultationCta } from '@/features/landing/components/consultation-cta';
import { SiteFooter } from '@/features/landing/components/site-footer';
import { SiteNav } from '@/features/landing/components/site-nav';
import { EXPRESS_ENTRY_TOOL_HREFS, TOOL_ENTRIES } from '@/features/landing/data/nav';
import { ProgrammeHero } from '@/features/programmes/components/programme-hero';
import { Link } from '@/i18n/navigation';

/** `/entree-express`: « Stanzy Entrée Express », the tools made for it, all in one place. */
export function ExpressEntryView(): ReactNode {
  const t = useTranslations('Programmes.ExpressEntry');
  const tTools = useTranslations('Home.Nav.Tools');
  const tNav = useTranslations('Home.Nav');
  const tools = TOOL_ENTRIES.filter((entry) => EXPRESS_ENTRY_TOOL_HREFS.includes(entry.href));
  return (
    <>
      <SiteNav />
      <main>
        <ProgrammeHero eyebrow={t('eyebrow')} title={t('title')} lead={t('lead')} />
        <section aria-labelledby="express-entry-tools" className="bg-off-white px-5 py-12 md:px-7 md:py-16">
          <div className="mx-auto max-w-6xl">
            <h2 id="express-entry-tools" className="font-heading text-2xl font-bold text-navy-deep md:text-3xl">
              {t('toolsTitle')}
            </h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map(({ href, icon: Icon, labelKey, descKey, comingSoon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="group flex h-full gap-4 rounded-2xl border border-fog bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-steel-blue hover:shadow-lg"
                  >
                    <span aria-hidden={true} className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blush">
                      <Icon className="size-5 text-rouge" />
                    </span>
                    <span className="flex flex-col">
                      <span className="inline-flex items-center gap-2 font-heading text-base font-bold text-navy-deep">
                        {tTools(labelKey)}
                        {comingSoon ? (
                          <span className="rounded-full bg-fog-light px-2 py-0.5 text-xs font-semibold text-slate">{tNav('comingSoon')}</span>
                        ) : null}
                      </span>
                      <span className="mt-1 text-sm leading-relaxed text-slate">{tTools(descKey)}</span>
                    </span>
                    <ArrowRight aria-hidden={true} className="ml-auto size-4 shrink-0 self-center text-slate-mute transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <ConsultationCta />
      </main>
      <SiteFooter />
    </>
  );
}

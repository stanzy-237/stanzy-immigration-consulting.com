import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PROGRAMME_DOORS } from '@/features/shared/data/programme-doors';
import { Link } from '@/i18n/navigation';

/** The three Programmes as cards, each opening its page. */
export function ProgrammeDoors({ headingLevel = 'h2' }: { headingLevel?: 'h2' | 'h3' }): ReactNode {
  const t = useTranslations('Programmes.Doors');
  const Heading = headingLevel;
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {PROGRAMME_DOORS.map(({ key, icon: Icon, href }) => (
        <li key={key}>
          <Link
            href={href}
            className="group flex h-full flex-col rounded-2xl border border-fog bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-steel-blue hover:shadow-lg"
          >
            <span aria-hidden={true} className="flex size-12 items-center justify-center rounded-xl bg-blush">
              <Icon className="size-6 text-rouge" />
            </span>
            <Heading className="mt-5 font-heading text-xl font-bold text-navy-deep">{t(`${key}.name`)}</Heading>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-slate">{t(`${key}.desc`)}</p>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-rouge">
              {t('open')}
              <ArrowRight aria-hidden={true} className="size-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

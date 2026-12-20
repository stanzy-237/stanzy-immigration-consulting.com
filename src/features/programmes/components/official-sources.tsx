import { ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';

import type { IrccSource } from '@/features/shared/data/ircc-sources';

/** The IRCC pages a Programme page rests on, in the visitor's language. */
export function OfficialSources({
  title,
  sources,
  lang,
}: {
  title: string;
  sources: ReadonlyArray<IrccSource>;
  lang: 'fr' | 'en';
}): ReactNode {
  return (
    <section aria-labelledby="programme-sources" className="bg-white px-5 pb-14 md:px-7">
      <div className="mx-auto max-w-4xl border-t border-fog pt-8">
        <h2 id="programme-sources" className="text-sm font-semibold tracking-wide text-slate-mute uppercase">
          {title}
        </h2>
        <ul className="mt-4 flex flex-col gap-2">
          {sources.map((source) => (
            <li key={source[lang].url}>
              <a
                href={source[lang].url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1.5 text-sm text-navy-deep underline decoration-fog underline-offset-4 hover:decoration-navy-deep"
              >
                {source[lang].title}
                <ArrowUpRight aria-hidden={true} className="mt-0.5 size-3.5 shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

import type { ReactNode } from 'react';

/** A Programme page's heading: eyebrow, the page's one H1, and its lead. */
export function ProgrammeHero({ eyebrow, title, lead }: { eyebrow: string; title: string; lead: string }): ReactNode {
  return (
    <section className="bg-white px-5 pt-12 pb-10 md:px-7 md:pt-20 md:pb-14">
      <div className="mx-auto max-w-4xl">
        <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest text-rouge uppercase">
          <span aria-hidden={true} className="h-1 w-4 shrink-0 rounded-full bg-rouge" />
          {eyebrow}
        </p>
        <h1 className="mt-4 font-heading text-4xl font-bold tracking-tight text-navy-deep md:text-5xl">{title}</h1>
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-slate md:text-lg">{lead}</p>
      </div>
    </section>
  );
}

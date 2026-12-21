'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronRight, FileText, Sparkles } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { documentPath } from '@/features/ai/lib/limits';
import { PRESS } from '@/features/consultation/lib/styles';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';

/**
 * Mon espace → the way into the Outils IA (Paper `Mon espace v2 · 7 Accès
 * Outils IA`): on a computer a card with the last document and « Mes
 * documents »; on a phone one row under Stanzy.
 */
export function AiSpaceCard(): ReactNode {
  const t = useTranslations('AiDocuments.space');
  const format = useFormatter();
  const now = useNow();
  const trpc = useTRPC();
  const { data } = useQuery(trpc.ai.documents.list.queryOptions());
  const last = data?.documents[0];

  return (
    <>
      {/* Phone: one row. */}
      <Link
        href="/mon-espace/outils-ia"
        className={cn(PRESS, 'mt-4 flex items-center gap-3 rounded-2xl border border-fog-light bg-white px-3.5 py-3 sm:hidden')}
      >
        <span aria-hidden={true} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-blush">
          <Sparkles className="size-5 text-rouge" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-ink">{t('rowTitle')}</span>
          <span className="block truncate text-body-sm text-slate">{last ? last.title : t('hint')}</span>
        </span>
        <ChevronRight aria-hidden={true} className="size-4 shrink-0 text-ink" />
      </Link>

      {/* Computer: the card. */}
      <section aria-labelledby="ai-space-title" className="mt-6 flex flex-col gap-3.5 rounded-2xl border border-fog-light bg-white p-5 max-sm:hidden">
        <div className="flex items-center gap-3.5">
          <span aria-hidden={true} className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blush">
            <Sparkles className="size-5 text-rouge" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="ai-space-title" className="text-base font-bold text-ink">
              {t('title')}
            </h2>
            <p className="text-body-sm text-slate">{t('hint')}</p>
          </div>
        </div>
        {last ? (
          <Link href={documentPath(last.id)} className="flex items-center gap-2.5 rounded-xl bg-off-white px-3 py-2.5 hover:bg-ice-blue">
            <FileText aria-hidden={true} className="size-4 shrink-0 text-steel-blue" />
            <span className="min-w-0 flex-1 truncate text-body-sm font-semibold text-ink">{last.title}</span>
            <span className="shrink-0 text-caption text-slate">{format.relativeTime(last.updatedAt, now)}</span>
          </Link>
        ) : null}
        <Link
          href="/mon-espace/outils-ia"
          className={cn(PRESS, 'flex h-11 items-center justify-center gap-2 rounded-full border border-fog text-sm font-bold text-ink hover:bg-fog-light')}
        >
          {last ? t('open') : t('start')}
          <ArrowRight aria-hidden={true} className="size-4" />
        </Link>
      </section>
    </>
  );
}

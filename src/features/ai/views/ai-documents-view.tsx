'use client';

import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { FileText, Plus, ShieldCheck } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { documentPath, FREE_RETOUCHES } from '@/features/ai/lib/limits';
import { LABEL_CLASS, PRESS } from '@/features/consultation/lib/styles';
import { SiteFooter } from '@/features/landing/components/site-footer';
import { SiteNav } from '@/features/landing/components/site-nav';
import { Link, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';

const DOUALA = 'Africa/Douala';

/**
 * Mon espace → Outils IA → Mes documents (#196, Paper `Outils IA · 1 Mes
 * documents`): the Account's documents, newest first, and « Nouveau document »,
 * a blank page in the editor (free, no AI).
 */
export function AiDocumentsView(): ReactNode {
  const t = useTranslations('AiDocuments');
  const trpc = useTRPC();
  const router = useRouter();
  const create = useMutation(
    trpc.ai.documents.create.mutationOptions({ onSuccess: ({ id }) => router.push(documentPath(id)), onError: () => toast.add({ title: t('createFailed'), type: 'error' }) }),
  );

  return (
    <>
      <SiteNav />
      <main className="min-h-screen bg-off-white px-4 pt-6 pb-24 lg:pt-14">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <p className={cn(LABEL_CLASS, 'text-slate')}>{t('eyebrow')}</p>
              <h1 className="font-heading text-h2 leading-11 font-extrabold tracking-tight text-ink lg:text-5xl lg:leading-13">{t('title')}</h1>
            </div>
            <button
              type="button"
              disabled={create.isPending}
              onClick={() => create.mutate({ title: t('newTitle') })}
              className={cn(PRESS, 'inline-flex h-11 items-center gap-2 rounded-full bg-navy-deep px-5 text-sm font-bold text-white hover:bg-navy-80 disabled:opacity-60')}
            >
              <Plus aria-hidden={true} className="size-4" />
              {t('new')}
            </button>
          </div>
          <QueryBoundary fallback={<DocumentListSkeleton />}>
            <DocumentList />
          </QueryBoundary>
          <p className="flex items-center gap-2 text-caption text-slate">
            <ShieldCheck aria-hidden={true} className="size-4 shrink-0 text-leaf" />
            {t('privacy')}
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

function DocumentList(): ReactNode {
  const t = useTranslations('AiDocuments');
  const format = useFormatter();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.ai.documents.list.queryOptions());

  return (
    <section aria-labelledby="ai-documents-title" className="rounded-3xl border border-fog-light bg-white px-4 py-2 sm:px-5">
      <header className="flex items-center justify-between gap-3 border-b border-fog-light py-3.5">
        <h2 id="ai-documents-title" className="font-heading text-lg font-bold text-ink">
          {t('listTitle')}
        </h2>
        <p className="hidden text-caption text-slate sm:block">{t('order')}</p>
      </header>
      {data.documents.length === 0 ? (
        <p className="py-6 text-sm text-slate">{t('empty')}</p>
      ) : (
        <ul className="divide-y divide-fog-light">
          {data.documents.map((doc) => (
            <li key={doc.id}>
              <Link href={documentPath(doc.id)} className="group flex items-center gap-3.5 py-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-ice-blue text-navy-80">
                  <FileText aria-hidden={true} className="size-4.5" />
                </span>
                <span className="flex min-w-0 grow flex-col gap-0.5">
                  <span className="truncate text-sm font-bold text-ink group-hover:underline">{doc.title}</span>
                  <span className="text-caption text-slate">
                    {t('modified', { date: format.dateTime(doc.updatedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: DOUALA }) })}
                    {' · '}
                    {t('retouchesLeft', { count: Math.max(0, FREE_RETOUCHES - doc.retouchesUsed) })}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-navy-80">{t('open')}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DocumentListSkeleton(): ReactNode {
  const t = useTranslations('AiDocuments');
  return (
    <div role="status" className="flex flex-col gap-3 rounded-3xl border border-fog-light bg-white p-5">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton aria-hidden={true} className="h-6 w-40" />
      {[0, 1, 2].map((row) => (
        <Skeleton key={row} aria-hidden={true} className="h-12 w-full rounded-xl" />
      ))}
    </div>
  );
}

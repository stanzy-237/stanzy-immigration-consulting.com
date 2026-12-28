'use client';

import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, FileText, History, Loader2, Paperclip, Plus, Sparkles, X } from 'lucide-react';
import Image from 'next/image';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { EditorSheet } from '@/features/ai/components/editor-sheet';
import { useAiConsent } from '@/features/ai/hooks/use-ai-consent';
import { useImports, type JoinedFile } from '@/features/ai/hooks/use-imports';
import { AI_ERRORS, documentPath } from '@/features/ai/lib/limits';
import { LABEL_CLASS, PRESS } from '@/features/consultation/lib/styles';
import { SiteNav } from '@/features/landing/components/site-nav';
import { LOE_FILES_MAX, LOE_NEW_PATH, LOE_TEXT_MAX, LOE_TEXT_MIN, loeAction, loePath, loeRetryPath, type LoeLanguage } from '@/features/loe/lib/loe-letter';
import { Link, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';

/** How often a letter being written is checked. */
const POLL_MS = 1500;
const DOUALA = 'Africa/Douala';
const PISTES = ['refusal', 'funds', 'gap', 'program'] as const;

/** A tRPC error's message the screen has words for, or `generic`. */
function errorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return /^(LOE_|IMPORT_|INSUFFICIENT_CREDITS|CREDIT_COST_NOT_SET|AI_CONSENT_REQUIRED)/.test(message) ? message.split(/\s/)[0]! : 'generic';
}

/**
 * Mon espace → Outils IA → Lettre explicative (#198, Paper `Lettre explicative ·
 * 1 / 2 / 2b`): the Account's letters on the left (Récents), the composer or
 * one letter being written on the right. A phone gets its own bar and Récents
 * in a sheet. A written letter opens in the shared editor.
 */
function Shell({ activeId, children }: { activeId: string | null; children: ReactNode }): ReactNode {
  const t = useTranslations('LoeLetter');
  const [recentsOpen, setRecentsOpen] = useState(false);
  return (
    <>
      <div className="max-md:hidden">
        <SiteNav />
      </div>
      <header
        className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-off-white/95 px-4 py-1.5 backdrop-blur md:hidden"
        style={{ paddingTop: 'max(0.375rem, env(safe-area-inset-top))' }}
      >
        <Link href="/mon-espace/outils-ia" aria-label={t('back')} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-navy-deep">
          <ChevronLeft aria-hidden={true} className="size-4.5" />
        </Link>
        <p className="min-w-0 truncate font-heading text-lg font-bold text-ink">{t('title')}</p>
        <button
          type="button"
          onClick={() => setRecentsOpen(true)}
          aria-label={t('history')}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-navy-deep"
        >
          <History aria-hidden={true} className="size-4.5" />
        </button>
      </header>
      <main className="flex min-h-screen bg-off-white">
        <aside className="flex w-72 shrink-0 flex-col gap-5 border-r border-fog-light bg-white px-5 pt-7 max-md:hidden">
          <RecentsPanel activeId={activeId} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col items-center px-4 pt-3 pb-6 md:px-20 md:pt-5 md:pb-7">{children}</div>
      </main>
      <EditorSheet open={recentsOpen} onOpenChange={setRecentsOpen} title={t('history')} hideTitle={true}>
        <div className="flex flex-col gap-5 pt-2">
          <RecentsPanel activeId={activeId} />
        </div>
      </EditorSheet>
    </>
  );
}

function RecentsPanel({ activeId }: { activeId: string | null }): ReactNode {
  const t = useTranslations('LoeLetter');
  return (
    <>
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-navy-deep text-white">
          <FileText aria-hidden={true} className="size-4.5" />
        </span>
        <div className="flex flex-col">
          <p className={cn(LABEL_CLASS, 'text-slate')}>{t('eyebrow')}</p>
          <p className="font-heading text-lg leading-snug font-bold text-ink">{t('title')}</p>
        </div>
      </div>
      <Link
        href={LOE_NEW_PATH}
        className={cn(PRESS, 'flex h-11 shrink-0 items-center gap-2 rounded-full border border-fog px-4 font-heading text-base font-bold text-ink hover:bg-fog-light')}
      >
        <Plus aria-hidden={true} className="size-4" strokeWidth={2.4} />
        {t('newLetter')}
      </Link>
      <nav aria-label={t('recents')} className="flex flex-col gap-1">
        <p className="pb-1.5 font-label text-caption font-bold tracking-wide text-slate uppercase">{t('recents')}</p>
        <QueryBoundary fallback={<Skeleton className="h-14 w-full rounded-lg" />}>
          <LetterList activeId={activeId} />
        </QueryBoundary>
      </nav>
      <div className="flex flex-col gap-1">
        <p className="pb-1.5 font-label text-caption font-bold tracking-wide text-slate uppercase">{t('otherTools')}</p>
        <Link href="/outils/cnp" className="rounded-lg px-3 py-2 text-sm text-ink hover:bg-fog-light">
          {t('cnp')}
        </Link>
        <Link href="/mon-espace/outils-ia" className="rounded-lg px-3 py-2 text-sm text-ink hover:bg-fog-light">
          {t('myDocuments')}
        </Link>
      </div>
    </>
  );
}

function LetterList({ activeId }: { activeId: string | null }): ReactNode {
  const t = useTranslations('LoeLetter');
  const format = useFormatter();
  const locale = useLocale();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.loe.list.queryOptions());
  if (data.letters.length === 0) return <p className="px-3 text-sm text-slate">{t('noLetters')}</p>;
  return data.letters.map((letter) => (
    <Link
      key={letter.id}
      href={letter.status === 'SUCCEEDED' && letter.documentId ? documentPath(letter.documentId) : loePath(letter.id)}
      aria-current={letter.id === activeId ? 'page' : undefined}
      className={cn('flex flex-col gap-0.5 rounded-lg px-3 py-2.5 hover:bg-fog-light', letter.id === activeId && 'bg-ice-blue hover:bg-ice-blue')}
    >
      <span className="truncate text-sm font-semibold text-ink">{letter.title ?? (letter.caseTitle ? letter.caseTitle[locale === 'en' ? 'en' : 'fr'] : null) ?? letter.excerpt ?? t('untitled')}</span>
      <span className="text-caption text-slate">
        {letter.status === 'RUNNING' ? t('now') : format.dateTime(letter.updatedAt, { day: 'numeric', month: 'short', timeZone: DOUALA })}
        {' · '}
        {t(`status.${letter.status === 'RUNNING' || letter.status === 'FAILED' ? letter.status : 'SUCCEEDED'}`)}
      </span>
    </Link>
  ));
}

function StanzyFace(): ReactNode {
  return <Image src="/stanzy/idle.svg" alt="" width={40} height={40} className="size-10 shrink-0 rounded-2xl bg-ice-blue object-cover object-top" />;
}

/** « X cr · solde N »: what the letter will cost, known before the click. */
function useCost(files: number) {
  const trpc = useTRPC();
  const offer = useQuery(trpc.credits.offer.queryOptions());
  const balance = useQuery(trpc.credits.balance.queryOptions());
  const action = loeAction(files);
  return { credits: offer.data?.costs.find((cost) => cost.action === action)?.credits ?? null, balance: balance.data?.balance ?? null };
}

// ─── 1 Racontez votre situation ─────────────────────────────────────────────

/** A new letter; `from` starts it again from a failed one's text. */
export function LoeNewView({ from }: { from?: string | null }): ReactNode {
  const t = useTranslations('LoeLetter');
  const locale = useLocale();
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const previous = useQuery({ ...trpc.loe.get.queryOptions({ letterId: from ?? '' }), enabled: Boolean(from) });
  const [text, setText] = useState('');
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !previous.data) return;
    prefilled.current = true;
    setText(previous.data.request.text);
  }, [previous.data]);

  const imports = useImports({ max: LOE_FILES_MAX });
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const { ensure, dialog } = useAiConsent();
  const cost = useCost(imports.ids.length);
  const draft = useMutation(trpc.loe.draft.mutationOptions());
  const create = useMutation(trpc.ai.documents.create.mutationOptions());
  const trimmed = text.trim();
  const canDraft = trimmed.length >= LOE_TEXT_MIN && !draft.isPending && !imports.working;

  const pick = () => void ensure(() => input.current?.click());
  const submit = () =>
    void ensure(async () => {
      if (!canDraft) return;
      try {
        const { letterId } = await draft.mutateAsync({ text: trimmed, importIds: imports.ids, language: (locale === 'en' ? 'en' : 'fr') satisfies LoeLanguage });
        void queryClient.invalidateQueries({ queryKey: trpc.loe.list.queryKey() });
        void queryClient.invalidateQueries({ queryKey: trpc.credits.balance.queryKey() });
        imports.clear();
        router.push(loePath(letterId));
      } catch (error) {
        toast.add({ title: t(`errors.${errorKey(error)}`), type: 'error' });
      }
    });
  const manual = () =>
    create.mutate(
      { title: t('manualTitle') },
      { onSuccess: ({ id }) => router.push(documentPath(id)), onError: () => toast.add({ title: t('errors.createFailed'), type: 'error' }) },
    );
  const start = (key: (typeof PISTES)[number]) => {
    if (!trimmed) setText(t(`starters.${key}`));
    area.current?.focus();
  };

  const costLine = (mobile: boolean) =>
    cost.credits === null
      ? cost.balance === null
        ? null
        : t('balance', { balance: cost.balance })
      : t.rich(mobile ? 'costMobile' : 'cost', { credits: cost.credits, balance: cost.balance ?? '…', b: (chunks) => <b className="font-bold text-ink">{chunks}</b> });

  const pistes = (
    <div role="group" aria-label={t('pistes.label')} className="flex w-full max-w-180 flex-wrap gap-2 md:justify-center">
      {PISTES.map((key, index) => (
        <button
          key={key}
          type="button"
          onClick={() => start(key)}
          className={cn(
            'inline-flex h-9 items-center rounded-full border border-fog bg-white px-3.5 font-label text-body-sm leading-4.5 font-bold tracking-normal text-ink normal-case hover:bg-fog-light',
            index > 1 && 'max-md:hidden',
          )}
        >
          {t(`pistes.${key}`)}
        </button>
      ))}
      <button
        type="button"
        onClick={manual}
        disabled={create.isPending}
        className="inline-flex h-9 items-center rounded-full border border-dashed border-fog px-3.5 font-label text-body-sm leading-4.5 font-bold tracking-normal text-steel-blue normal-case hover:bg-fog-light disabled:opacity-60"
      >
        <span className="max-md:hidden">{t('manual')}</span>
        <span className="md:hidden">{t('manualShort')}</span>
      </button>
    </div>
  );

  return (
    <Shell activeId={null}>
      <div className="flex w-full flex-1 flex-col items-center gap-7 md:justify-center">
        <div className="flex w-full max-w-180 flex-col gap-2.5 max-md:flex-1 max-md:justify-center md:items-center md:text-center">
          <h1 className="font-heading text-h2 leading-11 font-extrabold tracking-tight text-ink max-md:text-4xl max-md:leading-tight">{t('heading')}</h1>
          <p className="text-base text-slate max-md:hidden">{t('lead')}</p>
          <p className="text-base text-slate md:hidden">{t('leadMobile')}</p>
          <div className="pt-2 md:hidden">{pistes}</div>
        </div>

        <div className="flex w-full max-w-180 shrink-0 flex-col gap-3.5 rounded-3xl border border-fog bg-white p-4.5 shadow-lg shadow-navy-deep/10">
          <textarea
            ref={area}
            value={text}
            maxLength={LOE_TEXT_MAX}
            rows={4}
            aria-label={t('placeholder')}
            placeholder={t('placeholder')}
            onChange={(event) => setText(event.target.value)}
            className="min-h-24 resize-none bg-transparent text-base text-ink outline-none placeholder:text-slate-mute max-md:min-h-16"
          />
          {imports.files.length ? (
            <ul className="flex flex-wrap gap-2">
              {imports.files.map((file) => (
                <FileChip key={file.key} file={file} onRemove={() => imports.remove(file.key)} />
              ))}
            </ul>
          ) : null}
          {trimmed.length > 0 && trimmed.length < LOE_TEXT_MIN ? <p className="text-caption text-slate">{t('tooShort', { min: LOE_TEXT_MIN })}</p> : null}
          <div className="flex items-center justify-between gap-3 border-t border-fog-light pt-3 max-md:border-t-0 max-md:pt-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={pick}
                disabled={imports.files.length >= LOE_FILES_MAX}
                aria-label={t('attach')}
                className="flex size-10 shrink-0 items-center justify-center rounded-full border border-fog text-navy-deep hover:bg-fog-light disabled:opacity-40"
              >
                <Paperclip aria-hidden={true} className="size-4.5" />
              </button>
              <p className="text-body-sm text-slate max-md:hidden">{t('limits')}</p>
            </div>
            <div className="flex items-center gap-3.5">
              <p className="text-body-sm text-slate max-md:hidden">{costLine(false)}</p>
              <p className="text-caption text-slate md:hidden">{costLine(true)}</p>
              <button
                type="button"
                onClick={submit}
                disabled={!canDraft}
                className={cn(PRESS, 'inline-flex h-11 items-center gap-2 rounded-full bg-rouge px-5 font-heading text-base font-bold text-white hover:bg-crimson disabled:opacity-50')}
              >
                {draft.isPending ? <Loader2 aria-hidden={true} className="size-4 animate-spin" /> : <Sparkles aria-hidden={true} className="size-4 max-md:hidden" />}
                <span className="max-md:hidden">{t('draft')}</span>
                <span className="md:hidden">{t('draftShort')}</span>
              </button>
            </div>
          </div>
          <input
            ref={input}
            type="file"
            multiple={true}
            accept="application/pdf"
            className="hidden"
            onChange={(event) => {
              const picked = Array.from(event.target.files ?? []);
              event.target.value = '';
              void imports.join(picked);
            }}
          />
        </div>

        <div className="w-full max-md:hidden">
          <div className="flex justify-center">{pistes}</div>
        </div>
      </div>
      {dialog}
    </Shell>
  );
}

function FileChip({ file, onRemove }: { file: JoinedFile; onRemove: () => void }): ReactNode {
  const t = useTranslations('LoeLetter');
  return (
    <li className={cn('flex h-9 items-center gap-2 rounded-lg border bg-off-white pr-1 pl-3', file.status === 'failed' ? 'border-rose' : 'border-fog-light')}>
      <span className="font-label text-xs font-extrabold tracking-normal text-rouge">PDF</span>
      <span className="max-w-48 truncate text-body-sm text-ink">{file.name}</span>
      {file.status === 'working' ? <Loader2 aria-label={t('preparing')} className="size-3.5 animate-spin text-slate" /> : null}
      {file.status === 'failed' ? <span className="text-caption text-rouge">{t(`errors.${file.error ?? AI_ERRORS.unreadable}`)}</span> : null}
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('removeFile', { name: file.name })}
        className="flex size-7 items-center justify-center rounded text-slate hover:bg-fog-light"
      >
        <X aria-hidden={true} className="size-3.5" />
      </button>
    </li>
  );
}

// ─── 2 Rédaction en cours / 2b Rédaction échouée ────────────────────────────

export function LoeLetterView({ letterId }: { letterId: string }): ReactNode {
  const t = useTranslations('LoeLetter');
  return (
    <QueryBoundary
      fallback={
        <Shell activeId={letterId}>
          <div role="status" aria-label={t('opening')} className="flex w-full max-w-180 flex-1 flex-col justify-end gap-4">
            <Skeleton className="h-28 w-2/3 self-end rounded-2xl" />
            <Skeleton className="h-40 w-full rounded-2xl" />
          </div>
        </Shell>
      }
    >
      <Letter letterId={letterId} />
    </QueryBoundary>
  );
}

function Letter({ letterId }: { letterId: string }): ReactNode {
  const t = useTranslations('LoeLetter');
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: letter } = useSuspenseQuery({
    ...trpc.loe.get.queryOptions({ letterId }),
    refetchInterval: (query) => (query.state.data?.status === 'RUNNING' ? POLL_MS : false),
  });

  // Written: it opens in the editor. Failed: the refund shows in the balance.
  useEffect(() => {
    if (letter.status === 'RUNNING') return;
    void queryClient.invalidateQueries({ queryKey: trpc.loe.list.queryKey() });
    void queryClient.invalidateQueries({ queryKey: trpc.credits.balance.queryKey() });
    if (letter.status === 'SUCCEEDED' && letter.documentId) router.replace(documentPath(letter.documentId));
  }, [letter.status, letter.documentId, queryClient, router, trpc]);

  const files = letter.request.files;
  const failed = letter.status === 'FAILED';

  return (
    <Shell activeId={letterId}>
      <div className="flex w-full flex-1 flex-col items-center justify-end gap-4.5">
        <div className="flex w-full max-w-180 flex-col items-end gap-2">
          <p className="max-w-130 rounded-2xl rounded-br-md bg-navy-deep px-4.5 py-3.5 text-base whitespace-pre-line text-white">{letter.request.text}</p>
          {files.length ? (
            <ul className="flex flex-wrap justify-end gap-2 max-md:hidden">
              {files.map((name) => (
                <li key={name} className="flex h-7.5 items-center rounded-md border border-fog-light bg-white px-2.5 text-caption text-ink">
                  {name}
                </li>
              ))}
            </ul>
          ) : null}
          {files.length ? <p className="text-caption text-slate md:hidden">{files.join(' · ')}</p> : null}
        </div>

        <div className="flex w-full max-w-180 items-start gap-3.5">
          <span className="max-md:hidden">
            <StanzyFace />
          </span>
          <div
            role={failed ? 'alert' : 'status'}
            className="flex min-w-0 flex-1 flex-col gap-2.5 rounded-2xl rounded-tl-md border border-fog-light bg-white p-4.5"
          >
            <p className="text-base font-semibold text-ink">{failed ? t('failed') : letter.status === 'SUCCEEDED' ? t('opening') : t('writing')}</p>
            <p className="flex items-center gap-2.5 text-body-sm text-ink">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-leaf text-white">
                <Check aria-hidden={true} className="size-3" strokeWidth={3} />
              </span>
              {t('read', { count: files.length })}
            </p>
            {failed ? (
              <p className="flex items-center gap-2.5 text-body-sm font-semibold text-ink">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-rouge text-white">
                  <X aria-hidden={true} className="size-3" strokeWidth={3} />
                </span>
                {t('interrupted')}
              </p>
            ) : (
              <p className="flex items-center gap-2.5 text-body-sm font-semibold text-ink">
                <Loader2 aria-hidden={true} className="size-5 shrink-0 animate-spin text-navy-deep" />
                {t('drafting')}
              </p>
            )}
            <p className="border-t border-fog-light pt-2.5 text-body-sm text-slate">
              {failed ? (
                <>
                  {t('refunded', { credits: letter.credits })}
                  {files.length ? ` ${t('filesDeleted')}` : null}
                </>
              ) : (
                <>
                  <span className="max-md:hidden">{t('waitNote')}</span>
                  <span className="md:hidden">{t('waitNoteMobile')}</span>
                </>
              )}
            </p>
            {failed ? (
              <Link
                href={loeRetryPath(letterId)}
                className={cn(
                  PRESS,
                  'inline-flex h-11 items-center justify-center rounded-full bg-navy-deep px-5.5 text-sm font-bold text-white hover:bg-navy-80 max-md:h-12 md:self-start',
                )}
              >
                {t('retry')}
              </Link>
            ) : null}
          </div>
        </div>

        {failed ? null : (
          <div aria-hidden={true} className="flex h-14 w-full max-w-180 items-center justify-between rounded-3xl border border-fog bg-white px-4 max-md:hidden">
            <p className="text-base text-slate-mute">{t('waitComposer')}</p>
            <span className="size-9 rounded-full bg-fog-light" />
          </div>
        )}
      </div>
    </Shell>
  );
}

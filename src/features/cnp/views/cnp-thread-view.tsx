'use client';

import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { ArrowUp, Briefcase, Check, ChevronLeft, History, Loader2, Paperclip, Pin, Plus, X } from 'lucide-react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { AiConsentDialog } from '@/features/ai/components/ai-consent-dialog';
import { EditorSheet } from '@/features/ai/components/editor-sheet';
import { useImports, type JoinedFile } from '@/features/ai/hooks/use-imports';
import { AI_ERRORS } from '@/features/ai/lib/limits';
import {
  CNP_FILES_MAX,
  CNP_TEXT_MAX,
  cnpThreadPath,
  type Employment,
  type Fact,
  FACT_KEYS,
  type FactKey,
  requiredFacts,
  type RoundBody,
  type UserBody,
} from '@/features/cnp/lib/cnp-thread';
import { LABEL_CLASS, PRESS } from '@/features/consultation/lib/styles';
import { SiteNav } from '@/features/landing/components/site-nav';
import { ACCEPTED } from '@/features/pdf-tools/lib/browser-pdf';
import { Link, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';

/** How often a running round is checked. */
const POLL_MS = 1500;

type Options = { employment: Employment | null; income: boolean; english: boolean };
type Pinned = { code: string; title: string | null; teer: number | null };

/** A tRPC error's code (`CNP_*`, `IMPORT_*`), or `generic`. */
function errorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return /^(CNP_|IMPORT_)/.test(message) ? message : 'generic';
}

/**
 * Mon espace → Outils IA → Recherche CNP (#197, Rédiger part 2; Paper
 * `Recherche CNP · 2p / 3p / 3q … Partie 2`): the Account's jobs on the left,
 * one job's thread on the right. A phone gets its own bar and the jobs in a sheet.
 */
function Shell({ activeId, mobileTitle, onTitle, children }: { activeId: string | null; mobileTitle: string; onTitle?: () => void; children: ReactNode }): ReactNode {
  const t = useTranslations('CnpThread');
  const [jobsOpen, setJobsOpen] = useState(false);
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
        {onTitle ? (
          <button type="button" onClick={onTitle} className="min-w-0 truncate font-heading text-lg font-bold text-ink">
            {mobileTitle}
          </button>
        ) : (
          <p className="min-w-0 truncate font-heading text-lg font-bold text-ink">{mobileTitle}</p>
        )}
        <button
          type="button"
          onClick={() => setJobsOpen(true)}
          aria-label={t('history')}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-navy-deep"
        >
          <History aria-hidden={true} className="size-4.5" />
        </button>
      </header>
      <main className="flex min-h-screen bg-off-white">
        <aside className="flex w-72 shrink-0 flex-col gap-5 border-r border-fog-light bg-white px-5 pt-7 max-md:hidden">
          <JobsPanel activeId={activeId} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col items-center px-4 pt-3 pb-6 md:px-20 md:pt-5 md:pb-7">{children}</div>
      </main>
      <EditorSheet open={jobsOpen} onOpenChange={setJobsOpen} title={t('yourJobs')} hideTitle={true}>
        <div className="flex flex-col gap-5 pt-2">
          <JobsPanel activeId={activeId} />
        </div>
      </EditorSheet>
    </>
  );
}

function JobsPanel({ activeId }: { activeId: string | null }): ReactNode {
  const t = useTranslations('CnpThread');
  return (
    <>
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-navy-deep text-white">
          <Briefcase aria-hidden={true} className="size-4.5" />
        </span>
        <div className="flex flex-col">
          <p className={cn(LABEL_CLASS, 'text-slate')}>{t('eyebrow')}</p>
          <p className="font-heading text-lg leading-snug font-bold text-ink">{t('title')}</p>
        </div>
      </div>
      <Link
        href="/outils/cnp"
        className={cn(PRESS, 'flex h-11 shrink-0 items-center gap-2 rounded-full border border-fog px-4 font-heading text-base font-bold text-ink hover:bg-fog-light')}
      >
        <Plus aria-hidden={true} className="size-4" strokeWidth={2.4} />
        {t('newJob')}
      </Link>
      <nav aria-label={t('yourJobs')} className="flex flex-col gap-1">
        <p className="pb-1.5 font-label text-caption font-bold tracking-wide text-slate uppercase">{t('yourJobs')}</p>
        <QueryBoundary fallback={<Skeleton className="h-14 w-full rounded-lg" />}>
          <JobList activeId={activeId} />
        </QueryBoundary>
      </nav>
      <div className="flex flex-col gap-1">
        <p className="pb-1.5 font-label text-caption font-bold tracking-wide text-slate uppercase">{t('shortcuts')}</p>
        <Link href="/mon-espace/outils-ia" className="rounded-lg px-3 py-2 text-sm text-ink hover:bg-fog-light">
          {t('myDocuments')}
        </Link>
      </div>
    </>
  );
}

function JobList({ activeId }: { activeId: string | null }): ReactNode {
  const t = useTranslations('CnpThread');
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.cnp.threads.list.queryOptions());
  if (data.threads.length === 0) return <p className="px-3 text-sm text-slate">{t('noJobs')}</p>;
  return data.threads.map((job) => (
    <Link
      key={job.id}
      href={cnpThreadPath(job.id)}
      aria-current={job.id === activeId ? 'page' : undefined}
      className={cn('flex flex-col gap-0.5 rounded-lg px-3 py-2.5 hover:bg-fog-light', job.id === activeId && 'bg-ice-blue hover:bg-ice-blue')}
    >
      <span className="truncate text-sm font-semibold text-ink">
        {job.employer ? t('jobName', { employer: job.employer, code: job.code }) : t('jobNameCode', { code: job.code })}
      </span>
      <span className="text-caption text-slate">{job.complete ? t('status.complete') : job.started ? t('status.rounds', { count: job.roundsLeft }) : t('status.new')}</span>
    </Link>
  ));
}

/** The pinned code, with « Changer » or « Infos de l'emploi ». */
function CodeBar({ pinned, action }: { pinned: Pinned; action: ReactNode }): ReactNode {
  const t = useTranslations('CnpThread');
  return (
    <div className="flex h-12 w-full max-w-190 shrink-0 items-center gap-2.5 rounded-2xl border border-fog-light bg-white px-4 max-md:hidden">
      <Pin aria-hidden={true} className="size-3.5 text-slate-mute" />
      <p className="font-heading text-base font-extrabold text-rouge">{pinned.code}</p>
      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
        {pinned.title}
        {pinned.teer !== null ? ` · ${t('teer', { teer: pinned.teer })}` : ''}
      </p>
      {action}
    </div>
  );
}

function StanzyFace(): ReactNode {
  return <Image src="/stanzy/idle.svg" alt="" width={40} height={40} className="size-10 shrink-0 rounded-2xl bg-ice-blue object-cover object-top" />;
}

/** The consent asked once, before the first document or round. */
function useConsent() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const status = useQuery(trpc.ai.status.queryOptions());
  const consent = useMutation(trpc.ai.consent.mutationOptions({ onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.ai.status.queryKey() }) }));
  const [open, setOpen] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const ensure = async (then: () => void) => {
    // Not loaded yet: asked, so a Client who agreed is never shown the notice again.
    const consented = status.data?.consented ?? (await queryClient.fetchQuery(trpc.ai.status.queryOptions()).catch(() => ({ consented: false }))).consented;
    if (consented) return then();
    pending.current = then;
    setOpen(true);
  };
  const dialog = (
    <AiConsentDialog
      open={open}
      onOpenChange={setOpen}
      accepting={consent.isPending}
      onAccept={() =>
        consent.mutate(undefined, {
          onSuccess: () => {
            setOpen(false);
            pending.current?.();
            pending.current = null;
          },
        })
      }
    />
  );
  return { ensure, dialog };
}

/**
 * The composer: what the Client types and joins. `full` is the first message
 * (chips, suggestions, limits); later ones are a single line.
 */
function Composer({
  full,
  options,
  onOptions,
  roundsLeft,
  sending,
  onSend,
}: {
  full: boolean;
  options: Options;
  onOptions: (next: Options) => void;
  roundsLeft: number;
  sending: boolean;
  onSend: (text: string, importIds: string[]) => Promise<boolean>;
}): ReactNode {
  const t = useTranslations('CnpThread');
  const [text, setText] = useState('');
  const imports = useImports({ max: CNP_FILES_MAX });
  const input = useRef<HTMLInputElement>(null);
  const { ensure, dialog } = useConsent();
  const canSend = roundsLeft > 0 && !sending && !imports.working && (text.trim().length > 0 || imports.ids.length > 0);

  const pick = () => void ensure(() => input.current?.click());
  const send = () =>
    void ensure(async () => {
      if (!canSend) return;
      if (await onSend(text.trim(), imports.ids)) {
        setText('');
        imports.clear();
      }
    });

  const chip = (active: boolean) =>
    cn(
      'inline-flex h-8 items-center rounded-full px-3 text-sm font-semibold transition-colors',
      active ? 'bg-navy-deep text-white' : 'bg-ice-blue text-navy-80 hover:bg-fog-light',
    );

  return (
    <div className={cn('flex w-full max-w-190 shrink-0 flex-col gap-3 border border-fog bg-white', full ? 'rounded-3xl p-4 shadow-sm' : 'rounded-3xl px-4 py-2')}>
      {full ? (
        <div role="group" aria-label={t('chips.label')} className="flex flex-wrap gap-1.5">
          {(['CURRENT', 'PAST'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={options.employment === value}
              onClick={() => onOptions({ ...options, employment: options.employment === value ? null : value })}
              className={chip(options.employment === value)}
            >
              {t(`chips.${value}`)}
            </button>
          ))}
          <button type="button" aria-pressed={options.income} onClick={() => onOptions({ ...options, income: !options.income })} className={chip(options.income)}>
            {t('chips.income')}
          </button>
          <button type="button" aria-pressed={options.english} onClick={() => onOptions({ ...options, english: !options.english })} className={chip(options.english)}>
            {t('chips.english')}
          </button>
        </div>
      ) : null}

      <div className={cn('flex gap-2', full ? 'flex-col' : 'items-center')}>
        <textarea
          value={text}
          maxLength={CNP_TEXT_MAX}
          rows={full ? 2 : 1}
          aria-label={full ? t('placeholder') : t('replyPlaceholder')}
          placeholder={full ? t('placeholder') : t('replyPlaceholder')}
          onChange={(event) => setText(event.target.value)}
          className="min-h-10 flex-1 resize-none bg-transparent py-2 text-base text-ink outline-none placeholder:text-slate-mute"
        />
        {!full ? (
          <>
            <button
              type="button"
              onClick={pick}
              aria-label={t('attach')}
              className="flex size-9 shrink-0 items-center justify-center rounded-full text-navy-deep hover:bg-fog-light"
            >
              <Paperclip aria-hidden={true} className="size-4.5" />
            </button>
            <button
              type="button"
              onClick={send}
              disabled={!canSend}
              aria-label={t('sendShort')}
              className={cn(PRESS, 'flex size-9 shrink-0 items-center justify-center rounded-full bg-navy-deep text-white disabled:opacity-40')}
            >
              {sending ? <Loader2 aria-hidden={true} className="size-4 animate-spin" /> : <ArrowUp aria-hidden={true} className="size-4" strokeWidth={2.4} />}
            </button>
          </>
        ) : null}
      </div>

      {imports.files.length ? (
        <ul className="flex flex-wrap gap-2">
          {imports.files.map((file) => (
            <FileChip key={file.key} file={file} onRemove={() => imports.remove(file.key)} />
          ))}
        </ul>
      ) : null}

      {full ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {(['jobSheet', 'company', 'contract', 'payslip'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={pick}
                className="inline-flex h-8 items-center rounded-lg border border-fog px-3 text-sm font-semibold text-navy-80 hover:bg-fog-light"
              >
                {t(`suggest.${key}`)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-fog-light pt-3">
            <p className="text-caption text-slate max-md:hidden">{t('limits', { count: roundsLeft })}</p>
            <p className="text-caption text-slate md:hidden">{t('limitsMobile', { count: roundsLeft })}</p>
            <button
              type="button"
              onClick={send}
              disabled={!canSend}
              className={cn(PRESS, 'inline-flex h-11 items-center gap-2 rounded-full bg-navy-deep px-6 text-sm font-bold text-white hover:bg-navy-80 disabled:opacity-50')}
            >
              {sending ? <Loader2 aria-hidden={true} className="size-4 animate-spin" /> : null}
              <span className="max-md:hidden">{t('send')}</span>
              <span className="md:hidden">{t('sendShort')}</span>
            </button>
          </div>
        </>
      ) : null}
      {roundsLeft === 0 ? <p className="text-caption text-honey">{t('noRoundsLeft')}</p> : null}

      <input
        ref={input}
        type="file"
        multiple={true}
        accept={ACCEPTED}
        className="hidden"
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []);
          event.target.value = '';
          void imports.join(picked);
        }}
      />
      {dialog}
    </div>
  );
}

function FileChip({ file, onRemove }: { file: JoinedFile; onRemove: () => void }): ReactNode {
  const t = useTranslations('CnpThread');
  return (
    <li className={cn('flex h-8 items-center gap-1.5 rounded-md border bg-white pr-1 pl-2.5', file.status === 'failed' ? 'border-rose' : 'border-fog-light')}>
      <span className="text-xs font-extrabold text-rouge">{file.image ? 'IMG' : 'PDF'}</span>
      <span className="max-w-40 truncate text-caption text-ink">{file.name}</span>
      {file.status === 'working' ? <Loader2 aria-label={t('preparing')} className="size-3.5 animate-spin text-slate" /> : null}
      {file.status === 'failed' ? <span className="text-caption text-rouge">{t(`errors.${file.error ?? AI_ERRORS.unreadable}`)}</span> : null}
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('removeFile', { name: file.name })}
        className="flex size-6 items-center justify-center rounded text-slate hover:bg-fog-light"
      >
        <X aria-hidden={true} className="size-3.5" />
      </button>
    </li>
  );
}

/** Stanzy's first words, before anything is sent. */
function Intro(): ReactNode {
  const t = useTranslations('CnpThread');
  return (
    <>
      <div className="flex w-full max-w-190 flex-col gap-2 md:hidden">
        <h1 className="font-heading text-h3 leading-tight font-extrabold tracking-tight text-ink">{t('mobileTitle')}</h1>
        <p className="text-base text-slate">{t('mobileLead')}</p>
      </div>
      <div className="flex w-full max-w-190 items-start gap-3.5 max-md:hidden">
        <StanzyFace />
        <div className="flex flex-1 flex-col gap-2 rounded-2xl rounded-tl-md border border-fog-light bg-white p-4.5">
          <p className="text-base text-ink">{t('intro')}</p>
          <p className="text-caption text-slate">{t('introNote')}</p>
        </div>
      </div>
    </>
  );
}

// ─── A new job, from a record's « Rédiger mes tâches » ───────────────────────

export function CnpNewThreadView({ pinned }: { pinned: Pinned }): ReactNode {
  const t = useTranslations('CnpThread');
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [options, setOptions] = useState<Options>({ employment: 'CURRENT', income: false, english: false });
  const create = useMutation(trpc.cnp.threads.create.mutationOptions());
  const ask = useMutation(trpc.cnp.threads.ask.mutationOptions());

  const send = async (text: string, importIds: string[]): Promise<boolean> => {
    try {
      const { id } = await create.mutateAsync({ code: pinned.code, ...options });
      void queryClient.invalidateQueries({ queryKey: trpc.cnp.threads.list.queryKey() });
      await ask.mutateAsync({ threadId: id, text, importIds }).catch((error: unknown) => {
        toast.add({ title: t(`errors.${errorKey(error)}`), type: 'error' });
      });
      router.replace(cnpThreadPath(id));
      return true;
    } catch (error) {
      toast.add({ title: t(`errors.${errorKey(error)}`), type: 'error' });
      return false;
    }
  };

  return (
    <Shell activeId={null} mobileTitle={t('jobNameCode', { code: pinned.code })}>
      <div className="flex w-full flex-1 flex-col items-center gap-4.5">
        <CodeBar
          pinned={pinned}
          action={
            <Link href="/outils/cnp" className="text-sm font-bold text-navy-deep underline underline-offset-2">
              {t('change')}
            </Link>
          }
        />
        <Intro />
        <div className="flex-1" />
        <Composer full={true} options={options} onOptions={setOptions} roundsLeft={3} sending={create.isPending || ask.isPending} onSend={send} />
      </div>
    </Shell>
  );
}

// ─── One job's thread ───────────────────────────────────────────────────────

export function CnpThreadView({ threadId }: { threadId: string }): ReactNode {
  const t = useTranslations('CnpThread');
  return (
    <QueryBoundary
      fallback={
        <Shell activeId={threadId} mobileTitle="">
          <div role="status" aria-label={t('reading')} className="flex w-full max-w-190 flex-col gap-4">
            <Skeleton className="h-12 w-full rounded-2xl" />
            <Skeleton className="h-28 w-2/3 self-end rounded-2xl" />
            <Skeleton className="h-48 w-full rounded-2xl" />
          </div>
        </Shell>
      }
    >
      <Thread threadId={threadId} />
    </QueryBoundary>
  );
}

function Thread({ threadId }: { threadId: string }): ReactNode {
  const t = useTranslations('CnpThread');
  const locale = useLocale();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: thread } = useSuspenseQuery({
    ...trpc.cnp.threads.get.queryOptions({ threadId }),
    refetchInterval: (query) => (query.state.data?.messages.some((m) => m.status === 'RUNNING') ? POLL_MS : false),
  });
  const [infosOpen, setInfosOpen] = useState(false);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: trpc.cnp.threads.get.queryKey({ threadId }) });
    void queryClient.invalidateQueries({ queryKey: trpc.cnp.threads.list.queryKey() });
  };
  const ask = useMutation(trpc.cnp.threads.ask.mutationOptions({ onSuccess: refresh }));
  const setOptions = useMutation(trpc.cnp.threads.setOptions.mutationOptions({ onSuccess: refresh }));

  const options: Options = { employment: thread.employment, income: thread.income, english: thread.english };
  const employer = thread.facts.find((fact) => fact.key === 'employer')?.value;
  const pinned: Pinned = { code: thread.code, title: locale === 'en' ? thread.titleEn : thread.titleFr, teer: thread.teer };
  const lastRound = thread.messages.findLast((m) => m.role === 'ASSISTANT');
  const running = thread.messages.some((m) => m.status === 'RUNNING');

  const send = async (text: string, importIds: string[]): Promise<boolean> => {
    try {
      await ask.mutateAsync({ threadId, text, importIds });
      return true;
    } catch (error) {
      toast.add({ title: t(`errors.${errorKey(error)}`), type: 'error' });
      return false;
    }
  };

  return (
    <Shell
      activeId={threadId}
      mobileTitle={employer ? t('jobName', { employer: employer.split(/[ ,]/)[0] ?? employer, code: thread.code }) : t('jobNameCode', { code: thread.code })}
      onTitle={() => setInfosOpen(true)}
    >
      <div className="flex w-full flex-1 flex-col items-center gap-4.5">
        <CodeBar
          pinned={pinned}
          action={
            <button type="button" onClick={() => setInfosOpen(true)} className="text-sm font-bold text-navy-deep underline underline-offset-2">
              {t('infosLink')}
            </button>
          }
        />
        {thread.messages.length === 0 ? <Intro /> : null}
        <ol className="flex w-full max-w-190 flex-col gap-4.5">
          {thread.messages.map((message) => (
            <li key={message.id}>
              {message.role === 'USER' ? (
                <UserMessage body={message.user} />
              ) : (
                <RoundMessage
                  status={message.status}
                  body={message.round}
                  missing={message.id === lastRound?.id ? thread.missing : null}
                  threadId={threadId}
                  onAnswered={refresh}
                />
              )}
            </li>
          ))}
        </ol>
        <div className="flex-1" />
        <Composer
          full={thread.messages.length === 0}
          options={options}
          onOptions={(next) => setOptions.mutate({ threadId, ...next })}
          roundsLeft={thread.roundsLeft}
          sending={ask.isPending || running}
          onSend={send}
        />
      </div>
      <InfosSheet open={infosOpen} onOpenChange={setInfosOpen} thread={thread} onSaved={refresh} />
    </Shell>
  );
}

function UserMessage({ body }: { body: UserBody | null }): ReactNode {
  if (!body) return null;
  return (
    <div className="flex flex-col items-end gap-2">
      {body.text ? <p className="max-w-135 rounded-2xl rounded-br-md bg-navy-deep px-4.5 py-3.5 text-base whitespace-pre-line text-white">{body.text}</p> : null}
      {body.files.length ? (
        <ul className="flex flex-wrap justify-end gap-2">
          {body.files.map((name) => (
            <li key={name} className="flex h-8 items-center gap-1.5 rounded-md border border-fog-light bg-white px-2.5">
              <span className="text-xs font-extrabold text-rouge">{/\.pdf$/i.test(name) ? 'PDF' : 'IMG'}</span>
              <span className="max-w-48 truncate text-caption text-ink">{name}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function RoundMessage({
  status,
  body,
  missing,
  threadId,
  onAnswered,
}: {
  status: string;
  body: RoundBody | null;
  missing: FactKey[] | null;
  threadId: string;
  onAnswered: () => void;
}): ReactNode {
  const t = useTranslations('CnpThread');
  return (
    <div className="flex items-start gap-3.5">
      <span className="max-md:hidden">
        <StanzyFace />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 rounded-2xl rounded-tl-md border border-fog-light bg-white p-4.5">
        {status === 'RUNNING' ? (
          <p role="status" className="flex items-center gap-2 text-base text-slate">
            <Loader2 aria-hidden={true} className="size-4 animate-spin" />
            {t('reading')}
          </p>
        ) : status === 'FAILED' || !body ? (
          <p className="text-base text-ink">{t('roundFailed')}</p>
        ) : (
          <>
            {body.found.length ? (
              <>
                <p className="text-base font-semibold text-ink">{t('readDocuments', { count: body.documents })}</p>
                <dl className="flex flex-col gap-1 rounded-lg bg-off-white px-3.5 py-3">
                  {body.found.map((fact) => (
                    <div key={fact.key} className="flex gap-2.5 max-md:flex-col max-md:gap-0">
                      <dt className="w-36 shrink-0 font-label text-sm font-bold text-slate">{t(`facts.${fact.key}`)}</dt>
                      <dd className="min-w-0 text-sm text-ink">{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="text-base text-ink">{t('nothingFound')}</p>
            )}
            {missing ? <MissingAnswers missing={missing} threadId={threadId} onAnswered={onAnswered} /> : null}
          </>
        )}
      </div>
    </div>
  );
}

/** What is still missing, answered in place: no AI, no round. */
function MissingAnswers({ missing, threadId, onAnswered }: { missing: FactKey[]; threadId: string; onAnswered: () => void }): ReactNode {
  const t = useTranslations('CnpThread');
  const trpc = useTRPC();
  const [values, setValues] = useState<Partial<Record<FactKey, string>>>({});
  const answer = useMutation(
    trpc.cnp.threads.answer.mutationOptions({
      onSuccess: () => {
        setValues({});
        onAnswered();
        toast.add({ title: t('answersSaved'), type: 'success' });
      },
      onError: () => toast.add({ title: t('errors.generic'), type: 'error' }),
    }),
  );
  if (missing.length === 0) {
    return (
      <p className="flex items-center gap-2 text-base text-leaf">
        <Check aria-hidden={true} className="size-4" />
        {t('allFound')}
      </p>
    );
  }
  const filled = missing.some((key) => values[key]?.trim());
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        answer.mutate({ threadId, answers: missing.map((key) => ({ key, value: values[key]?.trim() ?? '' })) });
      }}
    >
      <p className="text-base text-ink">{t('missing', { count: missing.length })}</p>
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {missing.map((key) => (
          <label key={key} className="flex flex-col gap-1">
            <span className="font-label text-caption font-bold text-slate">{t(`facts.${key}`)}</span>
            <input
              value={values[key] ?? ''}
              maxLength={1000}
              placeholder={t(`examples.${key}`)}
              onChange={(event) => setValues((v) => ({ ...v, [key]: event.target.value }))}
              className="h-11 rounded-xl border border-fog bg-white px-3 text-sm text-ink outline-none placeholder:text-slate-mute focus-visible:ring-2 focus-visible:ring-steel-blue/30 md:h-10"
            />
          </label>
        ))}
      </div>
      <p className="text-caption text-slate">{t('answersNote')}</p>
      <button
        type="submit"
        disabled={!filled || answer.isPending}
        className={cn(
          PRESS,
          'inline-flex h-11 items-center justify-center gap-2 self-stretch rounded-full bg-navy-deep px-4.5 text-sm font-semibold text-white disabled:opacity-50 md:h-10 md:self-end',
        )}
      >
        {answer.isPending ? <Loader2 aria-hidden={true} className="size-4 animate-spin" /> : null}
        {t('saveAnswers')}
      </button>
    </form>
  );
}

type ThreadData = { id: string; code: string; employment: Employment | null; income: boolean; facts: Fact[] };

/** « Infos de l'emploi »: the code and every fact, edited by their owner. */
function InfosSheet({ open, onOpenChange, thread, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; thread: ThreadData; onSaved: () => void }): ReactNode {
  const t = useTranslations('CnpThread');
  return (
    <EditorSheet open={open} onOpenChange={onOpenChange} title={t('infos.title')} hideTitle={true} className="max-h-dvh sm:max-w-xl">
      {open ? <InfosForm thread={thread} onDone={() => onOpenChange(false)} onSaved={onSaved} /> : null}
    </EditorSheet>
  );
}

function InfosForm({ thread, onDone, onSaved }: { thread: ThreadData; onDone: () => void; onSaved: () => void }): ReactNode {
  const t = useTranslations('CnpThread');
  const trpc = useTRPC();
  const known = new Map(thread.facts.map((fact) => [fact.key, fact]));
  const required = new Set(requiredFacts(thread));
  const keys = FACT_KEYS.filter((key) => known.has(key) || required.has(key));
  const [code, setCode] = useState(thread.code);
  const [values, setValues] = useState<Partial<Record<FactKey, string>>>(Object.fromEntries(thread.facts.map((fact) => [fact.key, fact.value])));
  const changeCode = useMutation(trpc.cnp.threads.changeCode.mutationOptions());
  const saveFacts = useMutation(trpc.cnp.threads.saveFacts.mutationOptions());
  const saving = changeCode.isPending || saveFacts.isPending;

  const save = async () => {
    try {
      if (code !== thread.code) await changeCode.mutateAsync({ threadId: thread.id, code });
      const facts = keys.flatMap((key) => (values[key]?.trim() ? [{ key, value: values[key]!.trim() }] : []));
      await saveFacts.mutateAsync({ threadId: thread.id, facts });
      onSaved();
      toast.add({ title: t('infos.saved'), type: 'success' });
      onDone();
    } catch (error) {
      toast.add({ title: t(`errors.${errorKey(error)}`), type: 'error' });
    }
  };

  const tag = (key: FactKey) => {
    const fact = known.get(key);
    if (fact && fact.value === values[key])
      return fact.source === 'document' ? <span className="text-steel-blue">{t('infos.fromDocument')}</span> : <span className="text-leaf">{t('infos.fromYou')}</span>;
    if (values[key]?.trim()) return <span className="text-leaf">{t('infos.fromYou')}</span>;
    return <span className="text-honey">{t('infos.toComplete')}</span>;
  };

  return (
    <form
      className="flex flex-col gap-4.5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <p className={cn(LABEL_CLASS, 'text-rouge')}>{thread.code}</p>
        <p aria-hidden={true} className="font-heading text-2xl font-extrabold tracking-tight text-ink">
          {t('infos.title')}
        </p>
        <p className="text-sm text-slate">{t('infos.lead')}</p>
      </div>
      <div className="flex flex-col gap-2.5">
        <label className="flex flex-col gap-1">
          <span className="flex justify-between font-label text-caption font-bold text-slate">
            {t('infos.code')}
            <span className="text-slate-mute">{t('infos.codeHint')}</span>
          </span>
          <input
            value={code}
            inputMode="numeric"
            maxLength={5}
            pattern="\d{5}"
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
            className="h-11 rounded-xl border border-fog px-3 text-sm font-bold text-rouge outline-none focus-visible:ring-2 focus-visible:ring-steel-blue/30 md:h-10"
          />
        </label>
        {keys.map((key) => (
          <label key={key} className="flex flex-col gap-1">
            <span className="flex justify-between font-label text-caption font-bold text-slate">
              {t(`facts.${key}`)}
              {tag(key)}
            </span>
            <input
              value={values[key] ?? ''}
              maxLength={1000}
              placeholder={t(`examples.${key}`)}
              onChange={(event) => setValues((v) => ({ ...v, [key]: event.target.value }))}
              className="h-11 rounded-xl border border-fog px-3 text-sm text-ink outline-none placeholder:text-slate-mute focus-visible:ring-2 focus-visible:ring-steel-blue/30 md:h-10"
            />
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3 max-md:flex-col-reverse max-md:items-stretch">
        <p className="text-caption text-slate max-md:text-center">{t('infos.private')}</p>
        <div className="flex gap-2">
          <button type="button" onClick={onDone} className="inline-flex h-11 items-center rounded-full border border-fog px-4.5 text-sm font-bold text-navy-deep max-md:hidden">
            {t('infos.cancel')}
          </button>
          <button
            type="submit"
            disabled={saving || code.length !== 5}
            className={cn(
              PRESS,
              'inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-navy-deep px-4.5 text-sm font-bold text-white disabled:opacity-50 max-md:h-12',
            )}
          >
            {saving ? <Loader2 aria-hidden={true} className="size-4 animate-spin" /> : null}
            {t('infos.save')}
          </button>
        </div>
      </div>
    </form>
  );
}

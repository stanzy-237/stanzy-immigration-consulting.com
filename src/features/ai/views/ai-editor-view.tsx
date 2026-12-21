'use client';

import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { NodeSelection } from '@tiptap/pm/state';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { AlignCenter, AlignLeft, AlignRight, Bold, ChevronDown, ChevronLeft, Download, FileText, Italic, Minus, PenLine, Plus, Sparkles, Trash2, Type } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { AiConsentDialog } from '@/features/ai/components/ai-consent-dialog';
import { DesktopToolbar, FormatSheet, toggleMark } from '@/features/ai/components/editor-toolbar';
import { SignatureSheet } from '@/features/ai/components/signature-sheet';
import { useAutosave, type SaveStatus } from '@/features/ai/hooks/use-autosave';
import { useRetouche } from '@/features/ai/hooks/use-retouche';
import { documentTreeSchema, FONT_STACKS, SIGNATURE_WIDTHS, type DocumentSettings, type TextAlign } from '@/features/ai/lib/document-body';
import { EDITOR_EXTENSIONS } from '@/features/ai/lib/editor-extensions';
import { documentExportPath, FREE_RETOUCHES } from '@/features/ai/lib/limits';
import { PRESS } from '@/features/consultation/lib/styles';
import { SiteNav } from '@/features/landing/components/site-nav';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/client';

/** How much a signature grows or shrinks per press, in px. */
const SIGNATURE_STEP = 30;

/**
 * Mon espace → Outils IA → a document in the editor (#196, Paper `Outils IA ·
 * 4 Éditeur …` and `Lettre explicative · 3 Éditeur · Mobile`): one page that
 * saves itself, formatting, « Retoucher » on a selection, a signature, and the
 * PDF and Word exports. The other AI actions come with their tools.
 */
export function AiEditorView({ id }: { id: string }): ReactNode {
  const t = useTranslations('AiEditor');
  return (
    <>
      <div className="max-md:hidden">
        <SiteNav />
      </div>
      <main className="min-h-dvh bg-off-white">
        <QueryBoundary fallback={<EditorSkeleton label={t('loading')} />}>
          <DocumentEditor id={id} />
        </QueryBoundary>
      </main>
    </>
  );
}

function EditorSkeleton({ label }: { label: string }): ReactNode {
  return (
    <div role="status" aria-label={label} className="mx-auto flex max-w-4xl flex-col gap-4 px-4 pt-6 md:pt-10">
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-12 w-full rounded-2xl max-md:hidden" />
      <Skeleton className="h-150 w-full rounded-2xl" />
    </div>
  );
}

function DocumentEditor({ id }: { id: string }): ReactNode {
  const t = useTranslations('AiEditor');
  const trpc = useTRPC();
  const { data: doc } = useSuspenseQuery(trpc.ai.documents.get.queryOptions({ id }));
  const [title, setTitle] = useState(doc.title);
  const [settings, setSettings] = useState<DocumentSettings>(doc.body.settings);
  const [signOpen, setSignOpen] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const autosave = useAutosave(id, () => toast.add({ title: t('saveFailed'), type: 'error' }));
  const draft = useRef({ title, settings });
  useEffect(() => {
    draft.current = { title, settings };
  });

  const editor = useEditor({
    extensions: EDITOR_EXTENSIONS,
    content: doc.body.doc,
    immediatelyRender: false,
    editorProps: { attributes: { 'aria-label': t('page'), class: 'ai-page outline-none' } },
    onUpdate: ({ editor: current }) => save(current),
  });

  /** Sends the page, its title and its settings to the autosave. */
  const save = useCallback(
    (current: Editor | null, next?: Partial<{ title: string; settings: DocumentSettings }>): void => {
      if (!current) return;
      const parsed = documentTreeSchema.safeParse(current.getJSON());
      if (!parsed.success) return;
      const { title: nextTitle, settings: nextSettings } = { ...draft.current, ...next };
      autosave.change({ title: nextTitle.trim() || doc.title, body: { version: 1, settings: nextSettings, doc: parsed.data } });
    },
    [autosave, doc.title],
  );

  const changeSettings = (next: DocumentSettings): void => {
    setSettings(next);
    save(editor, { settings: next });
  };

  const retouche = useRetouche({ documentId: id, editor, flush: autosave.flush });
  const { data: offer } = useQuery(trpc.credits.offer.queryOptions());
  const retoucheCost = offer?.costs.find((cost) => cost.action === 'RETOUCH')?.credits ?? null;
  const freeLeft = doc.freeRetouchesLeft;
  const retouchePrice = freeLeft > 0 ? t('retoucheFree', { left: freeLeft, total: FREE_RETOUCHES }) : retoucheCost !== null ? t('retouchePaid', { credits: retoucheCost }) : null;

  const pageStyle: CSSProperties = { fontFamily: FONT_STACKS[settings.font], fontSize: `${settings.size}pt`, lineHeight: settings.spacing * 1.4 };

  return (
    <>
      {/* Phone: its own bar (« ‹ », title, export). */}
      <header
        className="sticky top-0 z-30 flex items-center gap-2 border-b border-fog-light bg-white/95 px-3 py-2.5 backdrop-blur md:hidden"
        style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top))' }}
      >
        <Link href="/mon-espace/outils-ia" aria-label={t('back')} className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-ice-blue text-ink">
          <ChevronLeft aria-hidden={true} className="size-5" />
        </Link>
        <TitleInput
          value={title}
          onChange={(next) => {
            setTitle(next);
            save(editor, { title: next });
          }}
          className="min-w-0 flex-1 text-center text-base"
        />
        <ExportMenu id={id} flush={autosave.flush} compact={true} />
      </header>

      <div className="mx-auto flex max-w-4xl flex-col gap-4 px-3 pt-4 pb-32 md:px-4 md:pt-10 md:pb-24">
        {/* Computer: back, title, save state, Signer, Exporter. */}
        <div className="flex flex-col gap-3 max-md:hidden">
          <Link href="/mon-espace/outils-ia" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-ink hover:underline">
            <ChevronLeft aria-hidden={true} className="size-4" />
            {t('back')}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <TitleInput
              value={title}
              onChange={(next) => {
                setTitle(next);
                save(editor, { title: next });
              }}
              className="min-w-0 flex-1 font-heading text-h3 font-extrabold tracking-tight"
            />
            <SaveBadge status={autosave.status} />
            <button
              type="button"
              onClick={() => setSignOpen(true)}
              className={cn(PRESS, 'inline-flex h-11 items-center gap-2 rounded-full border border-fog-light bg-white px-4 text-sm font-bold text-ink hover:bg-fog-light')}
            >
              <PenLine aria-hidden={true} className="size-4" />
              {t('sign')}
            </button>
            <ExportMenu id={id} flush={autosave.flush} />
          </div>
          {editor ? <DesktopToolbar editor={editor} settings={settings} onSettings={changeSettings} /> : <Skeleton className="h-12 w-full rounded-2xl" />}
        </div>

        <div className="md:hidden">
          <SaveBadge status={autosave.status} />
        </div>

        <article className="rounded-2xl border border-fog-light bg-white px-5 py-8 text-ink shadow-sm md:min-h-232 md:px-16 md:py-14" style={pageStyle}>
          <EditorContent editor={editor} />
        </article>
      </div>

      {editor ? (
        <>
          <SelectionBubble editor={editor} price={retouchePrice} running={retouche.running} onRetouche={retouche.start} />
          <SignatureBubble editor={editor} />
          <MobileBar editor={editor} onFormat={() => setFormatOpen(true)} onSign={() => setSignOpen(true)} />
          <FormatSheet open={formatOpen} onOpenChange={setFormatOpen} editor={editor} settings={settings} onSettings={changeSettings} />
        </>
      ) : null}
      <SignatureSheet open={signOpen} onOpenChange={setSignOpen} onPlace={(png) => editor?.chain().focus().insertSignature(png).run()} />
      <AiConsentDialog open={retouche.consentOpen} onOpenChange={retouche.setConsentOpen} onAccept={() => void retouche.accept()} accepting={retouche.accepting} />
    </>
  );
}

/** The document's title, edited in place. */
function TitleInput({ value, onChange, className }: { value: string; onChange: (value: string) => void; className?: string }): ReactNode {
  const t = useTranslations('AiEditor');
  return (
    <input
      value={value}
      maxLength={120}
      aria-label={t('titleLabel')}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        'truncate rounded-lg bg-transparent px-1 text-ink outline-none hover:bg-fog-light/60 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-steel-blue/30',
        className,
      )}
    />
  );
}

function SaveBadge({ status }: { status: SaveStatus }): ReactNode {
  const t = useTranslations('AiEditor');
  const label = status === 'saved' ? t('saved') : status === 'saving' ? t('saving') : status === 'error' ? t('saveFailed') : t('unsaved');
  return (
    <p role="status" className={cn('text-caption font-semibold', status === 'saved' ? 'text-leaf' : status === 'error' ? 'text-rouge' : 'text-slate')}>
      {label}
    </p>
  );
}

/** « Exporter »: PDF or Word, of what the server holds (saved first). */
function ExportMenu({ id, flush, compact = false }: { id: string; flush: () => Promise<boolean>; compact?: boolean }): ReactNode {
  const t = useTranslations('AiEditor');
  const download = async (format: 'pdf' | 'docx'): Promise<void> => {
    if (!(await flush())) return;
    window.location.assign(documentExportPath(id, format));
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={compact ? t('export') : undefined}
        className={cn(
          PRESS,
          compact
            ? 'inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-ice-blue text-ink'
            : 'inline-flex h-11 items-center gap-2 rounded-full bg-navy-deep px-5 text-sm font-bold text-white hover:bg-navy-80',
        )}
      >
        <Download aria-hidden={true} className="size-4" />
        {compact ? null : (
          <>
            {t('export')}
            <ChevronDown aria-hidden={true} className="size-4" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 rounded-2xl p-1.5">
        {(
          [
            ['pdf', t('exportPdf'), t('exportPdfHint')],
            ['docx', t('exportWord'), t('exportWordHint')],
          ] as const
        ).map(([format, label, hint]) => (
          <DropdownMenuItem key={format} onClick={() => void download(format)} className="gap-3 rounded-xl px-3 py-2.5">
            <FileText aria-hidden={true} className={cn('size-5', format === 'pdf' ? 'text-rouge' : 'text-steel-blue')} />
            <span className="flex flex-col">
              <span className="text-sm font-bold text-ink">{label}</span>
              <span className="text-caption text-slate">{hint}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Over a text selection: « Retoucher » with its price, bold, italic. */
function SelectionBubble({ editor, price, running, onRetouche }: { editor: Editor; price: string | null; running: boolean; onRetouche: () => void }): ReactNode {
  const t = useTranslations('AiEditor');
  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ state }) => !state.selection.empty && !(state.selection instanceof NodeSelection)}
      className="flex items-center gap-0.5 rounded-full bg-navy-deep p-1 text-white shadow-lg"
    >
      <button
        type="button"
        disabled={running}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onRetouche}
        className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold hover:bg-white/10 disabled:opacity-70"
      >
        <Sparkles aria-hidden={true} className="size-4 text-rose" />
        {running ? t('retoucheRunning') : t('retouche')}
        {!running && price ? <span className="font-semibold text-white/70">· {price}</span> : null}
      </button>
      <span aria-hidden={true} className="h-5 w-px bg-white/20" />
      <BubbleButton label={t('bold')} onClick={() => toggleMark(editor, 'bold')}>
        <Bold aria-hidden={true} className="size-4" />
      </BubbleButton>
      <BubbleButton label={t('italic')} onClick={() => toggleMark(editor, 'italic')}>
        <Italic aria-hidden={true} className="size-4" />
      </BubbleButton>
    </BubbleMenu>
  );
}

function BubbleButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }): ReactNode {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="inline-flex size-9 items-center justify-center rounded-full hover:bg-white/10"
    >
      {children}
    </button>
  );
}

/** Over a selected signature: its size, its alignment, remove it. */
function SignatureBubble({ editor }: { editor: Editor }): ReactNode {
  const t = useTranslations('AiEditor.signature');
  const tAlign = useTranslations('AiEditor.aligns');
  const signature = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { selection } = current.state;
      if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'signature') return null;
      return { width: selection.node.attrs.width as number, align: ((selection.node.attrs.align as TextAlign | null) ?? 'left') as TextAlign };
    },
  });
  const aligns = [
    ['left', AlignLeft],
    ['center', AlignCenter],
    ['right', AlignRight],
  ] as const;
  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ state }) => state.selection instanceof NodeSelection && state.selection.node.type.name === 'signature'}
      className="flex items-center gap-0.5 rounded-full bg-navy-deep p-1 text-white shadow-lg"
    >
      <span className="px-2.5 text-sm font-bold">{t('selected')}</span>
      <BubbleButton label={t('smaller')} onClick={() => editor.commands.updateSignature({ width: (signature?.width ?? SIGNATURE_WIDTHS.initial) - SIGNATURE_STEP })}>
        <Minus aria-hidden={true} className="size-4" />
      </BubbleButton>
      <BubbleButton label={t('larger')} onClick={() => editor.commands.updateSignature({ width: (signature?.width ?? SIGNATURE_WIDTHS.initial) + SIGNATURE_STEP })}>
        <Plus aria-hidden={true} className="size-4" />
      </BubbleButton>
      <span aria-hidden={true} className="h-5 w-px bg-white/20" />
      {aligns.map(([align, Icon]) => (
        <BubbleButton key={align} label={tAlign(align)} onClick={() => editor.commands.updateSignature({ align })}>
          <Icon aria-hidden={true} className={cn('size-4', signature?.align === align ? 'text-rose' : '')} />
        </BubbleButton>
      ))}
      <span aria-hidden={true} className="h-5 w-px bg-white/20" />
      <BubbleButton label={t('remove')} onClick={() => editor.chain().focus().deleteSelection().run()}>
        <Trash2 aria-hidden={true} className="size-4" />
      </BubbleButton>
    </BubbleMenu>
  );
}

/** The phone's bottom bar: Mise en forme, Gras, Signer. */
function MobileBar({ editor, onFormat, onSign }: { editor: Editor; onFormat: () => void; onSign: () => void }): ReactNode {
  const t = useTranslations('AiEditor');
  const labelId = useId();
  const bold = useEditorState({ editor, selector: ({ editor: current }) => current.isActive('bold') });
  const items = [
    { key: 'format', label: t('toolbar'), icon: Type, onClick: onFormat, pressed: undefined },
    { key: 'bold', label: t('bold'), icon: Bold, onClick: () => toggleMark(editor, 'bold'), pressed: bold },
    { key: 'sign', label: t('sign'), icon: PenLine, onClick: onSign, pressed: undefined },
  ];
  return (
    <nav
      aria-labelledby={labelId}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-fog-light bg-white/95 backdrop-blur md:hidden"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      <span id={labelId} className="sr-only">
        {t('toolbar')}
      </span>
      <div className="grid grid-cols-3 px-2 pt-2">
        {items.map(({ key, label, icon: Icon, onClick, pressed }) => (
          <button
            key={key}
            type="button"
            aria-pressed={pressed}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onClick}
            className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-caption font-semibold text-ink"
          >
            <span className={cn('inline-flex size-9 items-center justify-center rounded-xl bg-ice-blue', pressed && 'bg-navy-deep text-white')}>
              <Icon aria-hidden={true} className="size-4" />
            </span>
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

'use client';

import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, List, ListOrdered, Minus, Plus, Strikethrough, Underline, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { EditorSheet } from '@/features/ai/components/editor-sheet';
import { DOCUMENT_FONTS, DOCUMENT_SIZES, DOCUMENT_SPACINGS, FONT_LABELS, TEXT_ALIGNS, type DocumentSettings, type TextAlign } from '@/features/ai/lib/document-body';
import { cn } from '@/lib/utils';

type Style = 'paragraph' | 'h1' | 'h2';
type Mark = 'bold' | 'italic' | 'underline' | 'strike';

const MARK_ICONS: Record<Mark, LucideIcon> = { bold: Bold, italic: Italic, underline: Underline, strike: Strikethrough };
const ALIGN_ICONS: Record<TextAlign, LucideIcon> = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify };

/** What the toolbar shows as on, read from the selection. */
export function useFormatState(editor: Editor | null) {
  return useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!current) return null;
      const style: Style = current.isActive('heading', { level: 1 }) ? 'h1' : current.isActive('heading', { level: 2 }) ? 'h2' : 'paragraph';
      const align = (TEXT_ALIGNS.find((value) => value !== 'left' && (current.isActive({ textAlign: value }) as boolean)) ?? 'left') as TextAlign;
      return {
        style,
        align,
        bold: current.isActive('bold'),
        italic: current.isActive('italic'),
        underline: current.isActive('underline'),
        strike: current.isActive('strike'),
        bulletList: current.isActive('bulletList'),
        orderedList: current.isActive('orderedList'),
      };
    },
  });
}

/** Applies a paragraph style to the selected blocks. */
export function setStyle(editor: Editor, style: Style): void {
  const chain = editor.chain().focus();
  if (style === 'paragraph') chain.setParagraph().run();
  else chain.setHeading({ level: style === 'h1' ? 1 : 2 }).run();
}

export function toggleMark(editor: Editor, mark: Mark): void {
  const chain = editor.chain().focus();
  if (mark === 'bold') chain.toggleBold().run();
  else if (mark === 'italic') chain.toggleItalic().run();
  else if (mark === 'underline') chain.toggleUnderline().run();
  else chain.toggleStrike().run();
}

const nextSize = (size: number, step: 1 | -1): number => {
  const index = DOCUMENT_SIZES.indexOf(size as (typeof DOCUMENT_SIZES)[number]);
  return DOCUMENT_SIZES[Math.min(DOCUMENT_SIZES.length - 1, Math.max(0, index + step))]!;
};

/** A square toggle: a mark, an alignment, a list. */
function ToolButton({ label, icon: Icon, active, onClick, className }: { label: string; icon: LucideIcon; active?: boolean; onClick: () => void; className?: string }): ReactNode {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink transition-colors hover:bg-fog-light',
        active && 'bg-ice-blue text-navy-deep',
        className,
      )}
    >
      <Icon aria-hidden={true} className="size-4" />
    </button>
  );
}

const SELECT_CLASS =
  'h-9 rounded-lg border border-transparent bg-transparent px-2 text-sm font-semibold text-ink outline-none hover:bg-fog-light focus-visible:border-steel-blue focus-visible:ring-2 focus-visible:ring-steel-blue/30';

function Divider(): ReactNode {
  return <span aria-hidden={true} className="mx-1 h-6 w-px shrink-0 bg-fog-light" />;
}

/**
 * The desktop toolbar (Paper `Outils IA · 2 Éditeur`): style, font, size and
 * line spacing (the whole document), marks, alignment, lists.
 */
export function DesktopToolbar({ editor, settings, onSettings }: { editor: Editor; settings: DocumentSettings; onSettings: (settings: DocumentSettings) => void }): ReactNode {
  const t = useTranslations('AiEditor');
  const state = useFormatState(editor);
  if (!state) return null;
  return (
    <div role="toolbar" aria-label={t('toolbar')} className="flex items-center gap-0.5 overflow-x-auto rounded-2xl border border-fog-light bg-white px-2 py-1.5 shadow-sm">
      <select aria-label={t('style')} value={state.style} onChange={(event) => setStyle(editor, event.target.value as Style)} className={cn(SELECT_CLASS, 'w-36')}>
        {(['paragraph', 'h1', 'h2'] as const).map((style) => (
          <option key={style} value={style}>
            {t(`styles.${style}`)}
          </option>
        ))}
      </select>
      <Divider />
      <select
        aria-label={t('font')}
        value={settings.font}
        onChange={(event) => onSettings({ ...settings, font: event.target.value as DocumentSettings['font'] })}
        className={cn(SELECT_CLASS, 'w-32')}
      >
        {DOCUMENT_FONTS.map((font) => (
          <option key={font} value={font}>
            {FONT_LABELS[font]}
          </option>
        ))}
      </select>
      <div className="flex items-center">
        <ToolButton label={t('smaller')} icon={Minus} onClick={() => onSettings({ ...settings, size: nextSize(settings.size, -1) as DocumentSettings['size'] })} />
        <span className="w-12 text-center text-sm font-semibold text-ink tabular-nums" aria-live="polite">
          <span className="sr-only">{t('size')} </span>
          {t('sizeValue', { size: settings.size })}
        </span>
        <ToolButton label={t('larger')} icon={Plus} onClick={() => onSettings({ ...settings, size: nextSize(settings.size, 1) as DocumentSettings['size'] })} />
      </div>
      <select
        aria-label={t('spacing')}
        value={settings.spacing}
        onChange={(event) => onSettings({ ...settings, spacing: Number(event.target.value) as DocumentSettings['spacing'] })}
        className={cn(SELECT_CLASS, 'w-20')}
      >
        {DOCUMENT_SPACINGS.map((spacing) => (
          <option key={spacing} value={spacing}>
            {spacing.toLocaleString()}
          </option>
        ))}
      </select>
      <Divider />
      {(Object.keys(MARK_ICONS) as Mark[]).map((mark) => (
        <ToolButton key={mark} label={t(mark)} icon={MARK_ICONS[mark]} active={state[mark]} onClick={() => toggleMark(editor, mark)} />
      ))}
      <Divider />
      {TEXT_ALIGNS.map((align) => (
        <ToolButton
          key={align}
          label={t(`aligns.${align}`)}
          icon={ALIGN_ICONS[align]}
          active={state.align === align}
          onClick={() => editor.chain().focus().setTextAlign(align).run()}
        />
      ))}
      <Divider />
      <ToolButton label={t('bulletList')} icon={List} active={state.bulletList} onClick={() => editor.chain().focus().toggleBulletList().run()} />
      <ToolButton label={t('orderedList')} icon={ListOrdered} active={state.orderedList} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
    </div>
  );
}

/** A labelled row of the mobile sheet. */
function SheetRow({ label, children }: { label: string; children: ReactNode }): ReactNode {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <p id={id} className="text-sm font-semibold text-slate">
        {label}
      </p>
      {children}
    </div>
  );
}

/** One of a row of choices, in the mobile sheet. */
function Choice({ active, onClick, children, label }: { active: boolean; onClick: () => void; children: ReactNode; label?: string }): ReactNode {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'flex h-11 flex-1 items-center justify-center rounded-xl border text-sm font-bold transition-colors',
        active ? 'border-navy-deep bg-ice-blue text-navy-deep' : 'border-fog-light bg-white text-ink',
      )}
    >
      {children}
    </button>
  );
}

/**
 * « Mise en forme » on a phone (Paper `Outils IA · 2 Éditeur · Mobile · Mise
 * en forme`): the same controls as the desktop toolbar, in a bottom sheet.
 */
export function FormatSheet({
  open,
  onOpenChange,
  editor,
  settings,
  onSettings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editor: Editor;
  settings: DocumentSettings;
  onSettings: (settings: DocumentSettings) => void;
}): ReactNode {
  const t = useTranslations('AiEditor');
  const state = useFormatState(editor);
  if (!state) return null;
  return (
    <EditorSheet open={open} onOpenChange={onOpenChange} title={t('toolbar')}>
      <div className="flex flex-col gap-5 pt-4">
        <SheetRow label={t('style')}>
          <div className="flex gap-2">
            {(['h1', 'h2', 'paragraph'] as const).map((style) => (
              <Choice key={style} active={state.style === style} onClick={() => setStyle(editor, style)}>
                {t(`stylesShort.${style}`)}
              </Choice>
            ))}
          </div>
        </SheetRow>
        <div className="flex gap-2">
          {(Object.keys(MARK_ICONS) as Mark[]).map((mark) => {
            const Icon = MARK_ICONS[mark];
            return (
              <Choice key={mark} label={t(mark)} active={state[mark]} onClick={() => toggleMark(editor, mark)}>
                <Icon aria-hidden={true} className="size-4" />
              </Choice>
            );
          })}
        </div>
        <SheetRow label={t('font')}>
          <div className="flex gap-2">
            {DOCUMENT_FONTS.map((font) => (
              <Choice key={font} active={settings.font === font} onClick={() => onSettings({ ...settings, font })}>
                {FONT_LABELS[font]}
              </Choice>
            ))}
          </div>
        </SheetRow>
        <div className="grid grid-cols-2 gap-4">
          <SheetRow label={t('size')}>
            <div className="flex h-11 items-center justify-between rounded-xl border border-fog-light px-1">
              <ToolButton label={t('smaller')} icon={Minus} onClick={() => onSettings({ ...settings, size: nextSize(settings.size, -1) as DocumentSettings['size'] })} />
              <span className="text-sm font-bold text-ink tabular-nums">{t('sizeValue', { size: settings.size })}</span>
              <ToolButton label={t('larger')} icon={Plus} onClick={() => onSettings({ ...settings, size: nextSize(settings.size, 1) as DocumentSettings['size'] })} />
            </div>
          </SheetRow>
          <SheetRow label={t('spacing')}>
            <select
              aria-label={t('spacing')}
              value={settings.spacing}
              onChange={(event) => onSettings({ ...settings, spacing: Number(event.target.value) as DocumentSettings['spacing'] })}
              className="h-11 rounded-xl border border-fog-light bg-white px-3 text-sm font-bold text-ink"
            >
              {DOCUMENT_SPACINGS.map((spacing) => (
                <option key={spacing} value={spacing}>
                  {spacing.toLocaleString()}
                </option>
              ))}
            </select>
          </SheetRow>
        </div>
        <SheetRow label={t('align')}>
          <div className="flex gap-2">
            {TEXT_ALIGNS.map((align) => {
              const Icon = ALIGN_ICONS[align];
              return (
                <Choice key={align} label={t(`aligns.${align}`)} active={state.align === align} onClick={() => editor.chain().focus().setTextAlign(align).run()}>
                  <Icon aria-hidden={true} className="size-4" />
                </Choice>
              );
            })}
          </div>
        </SheetRow>
        <button type="button" onClick={() => onOpenChange(false)} className="h-12 rounded-full bg-navy-deep text-sm font-bold text-white">
          {t('done')}
        </button>
      </div>
    </EditorSheet>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { useId, useMemo, useState, type ReactNode } from 'react';

import { EditorSheet } from '@/features/ai/components/editor-sheet';
import { SIGNATURE_MAX_CHARS } from '@/features/ai/lib/document-body';
import { PRESS } from '@/features/consultation/lib/styles';
import { SignaturePad } from '@/features/shared/components/signing/signature-pad';
import { INKS, type Ink } from '@/features/signatures/lib/inks';
import { cn } from '@/lib/utils';

type Mode = 'draw' | 'type';

/** The typed name, drawn in a handwriting face, cut to its ink, as a PNG data URL. */
export function typedSignature(name: string, ink: Ink): string | null {
  const text = name.trim();
  if (!text || typeof document === 'undefined') return null;
  const font = 'italic 56px "Segoe Script", "Brush Script MT", "Snell Roundhand", cursive';
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return null;
  probe.font = font;
  const width = Math.ceil(probe.measureText(text).width) + 24;
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(1200, width);
  canvas.height = 96;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.font = font;
  context.fillStyle = INKS[ink];
  context.textBaseline = 'middle';
  context.fillText(text, 12, 50, canvas.width - 24);
  return canvas.toDataURL('image/png');
}

/**
 * « Signer » (#196, Paper `Outils IA · 2 Éditeur · Signer`): the Client draws
 * or types their signature, then places it in the document. Free, no AI.
 */
export function SignatureSheet({ open, onOpenChange, onPlace }: { open: boolean; onOpenChange: (open: boolean) => void; onPlace: (png: string) => void }): ReactNode {
  const t = useTranslations('AiEditor.signature');
  return (
    <EditorSheet open={open} onOpenChange={onOpenChange} title={t('title')} className="sm:max-w-lg">
      {/* Mounted while open: a fresh pad each time. */}
      <SignatureForm
        onCancel={() => onOpenChange(false)}
        onPlace={(png) => {
          onPlace(png);
          onOpenChange(false);
        }}
      />
    </EditorSheet>
  );
}

function SignatureForm({ onCancel, onPlace }: { onCancel: () => void; onPlace: (png: string) => void }): ReactNode {
  const t = useTranslations('AiEditor.signature');
  const nameId = useId();
  const hintId = useId();
  const [mode, setMode] = useState<Mode>('draw');
  const [ink, setInk] = useState<Ink>('black');
  const [drawn, setDrawn] = useState<string | null>(null);
  const [name, setName] = useState('');
  const typed = useMemo(() => (mode === 'type' ? typedSignature(name, ink) : null), [ink, mode, name]);

  const png = mode === 'draw' ? drawn : typed;
  const ready = png !== null && png.length <= SIGNATURE_MAX_CHARS;

  return (
    <div className="flex flex-col gap-4 pt-3">
      <div role="tablist" aria-label={t('title')} className="grid grid-cols-2 gap-1 rounded-full bg-fog-light p-1">
        {(['draw', 'type'] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => setMode(value)}
            className={cn('h-9 rounded-full text-sm font-bold transition-colors', mode === value ? 'bg-white text-ink shadow-sm' : 'text-slate hover:text-ink')}
          >
            {t(value)}
          </button>
        ))}
      </div>

      {mode === 'draw' ? (
        <SignaturePad ink={ink} onChange={setDrawn} describedBy={hintId} />
      ) : (
        <div className="flex flex-col gap-2">
          <label htmlFor={nameId} className="text-sm font-semibold text-ink">
            {t('typeLabel')}
          </label>
          <input
            id={nameId}
            value={name}
            maxLength={60}
            autoComplete="name"
            placeholder={t('typePlaceholder')}
            onChange={(event) => setName(event.target.value)}
            aria-describedby={hintId}
            className="h-11 rounded-xl border border-fog bg-white px-3.5 text-base text-ink outline-none focus-visible:border-steel-blue focus-visible:ring-2 focus-visible:ring-steel-blue/30"
          />
          <div className="flex h-28 items-center justify-center rounded-2xl border border-dashed border-fog bg-off-white px-4">
            {typed ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local data URL
              <img src={typed} alt="" className="max-h-20 max-w-full" />
            ) : null}
          </div>
        </div>
      )}

      <fieldset className="flex items-center gap-3">
        <legend className="sr-only">{t('ink')}</legend>
        <span aria-hidden={true} className="text-sm font-semibold text-slate">
          {t('ink')}
        </span>
        {(Object.keys(INKS) as Ink[]).map((value) => (
          <label key={value} className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input type="radio" name="ink" value={value} checked={ink === value} onChange={() => setInk(value)} className="peer sr-only" />
            <span
              aria-hidden={true}
              className={cn(
                'size-6 rounded-full ring-2 ring-offset-2 transition-shadow peer-focus-visible:ring-steel-blue',
                ink === value ? 'ring-ink' : 'ring-transparent',
                value === 'black' ? 'bg-pen-black' : 'bg-pen-blue',
              )}
            />
            {t(`inks.${value}`)}
          </label>
        ))}
      </fieldset>

      <p id={hintId} className="text-caption text-slate">
        {t('hint')}
      </p>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={cn(PRESS, 'h-11 rounded-full px-5 text-sm font-bold text-ink hover:bg-fog-light')}>
          {t('cancel')}
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (png) onPlace(png);
          }}
          className={cn(PRESS, 'h-11 rounded-full bg-rouge px-5 text-sm font-bold text-white hover:bg-crimson disabled:opacity-50')}
        >
          {t('place')}
        </button>
      </div>
    </div>
  );
}

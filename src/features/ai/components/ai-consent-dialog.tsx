'use client';

import { Eye, ShieldCheck, Coins } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { EditorSheet } from '@/features/ai/components/editor-sheet';
import { LABEL_CLASS, PRESS } from '@/features/consultation/lib/styles';
import { cn } from '@/lib/utils';

/**
 * The AI notice, once per Account, before its first Action IA (Paper
 * `Outils IA · 2 Consentement IA`): what is sent, that nothing is kept, that
 * it is paid only when it works, and to reread.
 */
export function AiConsentDialog({
  open,
  onOpenChange,
  onAccept,
  accepting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccept: () => void;
  accepting: boolean;
}): ReactNode {
  const t = useTranslations('AiEditor.consent');
  const points = [
    { key: 'keep', icon: ShieldCheck, tone: 'bg-leaf-tint text-leaf' },
    { key: 'pay', icon: Coins, tone: 'bg-ice-blue text-navy-80' },
    { key: 'read', icon: Eye, tone: 'bg-blush text-rouge' },
  ] as const;
  return (
    <EditorSheet open={open} onOpenChange={onOpenChange} title={t('title')} hideTitle={true}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <p className={cn(LABEL_CLASS, 'text-rouge')}>{t('eyebrow')}</p>
          <p aria-hidden={true} className="font-heading text-2xl font-extrabold tracking-tight text-ink">
            {t('title')}
          </p>
          <p className="text-sm text-slate">{t('lead')}</p>
        </div>
        <ul className="flex flex-col gap-3.5">
          {points.map(({ key, icon: Icon, tone }) => (
            <li key={key} className="flex gap-3">
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', tone)}>
                <Icon aria-hidden={true} className="size-4" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-ink">{t(`${key}Title`)}</span>
                <span className="text-caption text-slate">{t(key)}</span>
              </span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={accepting}
          onClick={onAccept}
          className={cn(PRESS, 'h-12 rounded-full bg-rouge text-sm font-bold text-white hover:bg-crimson disabled:opacity-60')}
        >
          {t('accept')}
        </button>
        <button type="button" onClick={() => onOpenChange(false)} className="self-start text-sm font-semibold text-navy-deep hover:underline">
          {t('later')}
        </button>
      </div>
    </EditorSheet>
  );
}

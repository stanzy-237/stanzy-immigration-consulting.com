'use client';

import { ChevronLeft, Share } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { toast } from '@/components/ui/toast';
import { useAddressQuery } from '@/features/cnp/hooks/use-address-query';
import { Link } from '@/i18n/navigation';

/**
 * The phone's bar over a code's record (Paper: 1b Fiche CNP · Mobile): back
 * to the results it came from, the code, and share.
 */
export function CnpRecordBar({ code }: { code: string }): ReactNode {
  const t = useTranslations('Cnp.record');
  const [query] = useAddressQuery();

  const share = async () => {
    const url = window.location.href.split('?')[0];
    if (navigator.share) {
      await navigator.share({ title: document.title, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.add({ title: t('linkCopied'), type: 'success' });
  };

  return (
    <div className="flex h-13 items-center justify-between md:hidden">
      <Link
        href={query ? `/outils/cnp?q=${encodeURIComponent(query)}` : '/outils/cnp'}
        aria-label={t('back')}
        className="flex size-10 items-center justify-center rounded-full bg-white"
      >
        <ChevronLeft aria-hidden={true} className="size-4.5 text-navy-deep" strokeWidth={2.2} />
      </Link>
      <p className="font-heading text-lg font-bold text-ink">{t('code', { code })}</p>
      <button type="button" onClick={() => void share()} aria-label={t('share')} className="flex size-10 items-center justify-center rounded-full bg-white">
        <Share aria-hidden={true} className="size-4.5 text-navy-deep" />
      </button>
    </div>
  );
}

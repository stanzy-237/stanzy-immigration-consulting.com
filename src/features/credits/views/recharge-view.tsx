'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { QueryBoundary } from '@/components/query-boundary';
import { RechargeForm, RechargeSkeleton } from '@/features/credits/components/recharge-form';
import { SiteFooter } from '@/features/landing/components/site-footer';
import { SiteNav } from '@/features/landing/components/site-nav';
import { Link } from '@/i18n/navigation';

/** Mon espace → Mes crédits → Recharger (Paper `Crédits · 2 Recharger · Desktop`). */
export function RechargeView(): ReactNode {
  const t = useTranslations('Credits.recharge');
  return (
    <>
      <SiteNav />
      <main className="min-h-screen bg-off-white px-4 pt-8 pb-16 lg:pt-14 lg:pb-24">
        <div className="mx-auto flex max-w-6xl flex-col gap-6">
          <Link href="/mon-espace/credits" className="flex items-center gap-1.5 self-start text-body-sm font-semibold text-slate hover:text-ink">
            <ArrowLeft aria-hidden={true} className="size-4" />
            {t('back')}
          </Link>
          <h1 className="font-heading text-h2 leading-11 font-extrabold tracking-tight text-navy-deep lg:text-h1 lg:leading-14">{t('title')}</h1>
          <QueryBoundary fallback={<RechargeSkeleton variant="page" />}>
            <RechargeForm variant="page" />
          </QueryBoundary>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

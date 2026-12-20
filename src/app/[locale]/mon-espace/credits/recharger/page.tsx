import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireClient } from '@/features/auth/server/guards';
import { RechargeView } from '@/features/credits/views/recharge-view';
import type { LocaleParams } from '@/i18n/routing';
import { HydrateClient, prefetch, trpc } from '@/trpc/server';

export async function generateMetadata({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Credits.recharge' });
  return { title: t('metaTitle'), robots: { index: false } };
}

// Buying a Paquet de crédits through SasPay (#195).
export default async function Page({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireClient({ locale, dashboardPath: '/credits', next: '/mon-espace/credits/recharger' });
  prefetch(trpc.credits.offer.queryOptions());
  prefetch(trpc.credits.balance.queryOptions());
  return (
    <HydrateClient>
      <RechargeView />
    </HydrateClient>
  );
}

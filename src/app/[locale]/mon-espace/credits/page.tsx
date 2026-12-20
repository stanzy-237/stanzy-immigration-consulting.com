import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireClient } from '@/features/auth/server/guards';
import { MyCreditsView } from '@/features/credits/views/my-credits-view';
import type { LocaleParams } from '@/i18n/routing';
import { HydrateClient, prefetch, trpc } from '@/trpc/server';

export async function generateMetadata({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Credits.space' });
  return { title: t('metaTitle'), robots: { index: false } };
}

// Only the signed-in Account's credits (ADR 0005); the consultant sets them in the Tableau de bord.
export default async function Page({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireClient({ locale, dashboardPath: '/credits', next: '/mon-espace/credits' });
  prefetch(trpc.credits.balance.queryOptions());
  prefetch(trpc.credits.offer.queryOptions());
  prefetch(trpc.credits.history.queryOptions());
  return (
    <HydrateClient>
      <MyCreditsView />
    </HydrateClient>
  );
}

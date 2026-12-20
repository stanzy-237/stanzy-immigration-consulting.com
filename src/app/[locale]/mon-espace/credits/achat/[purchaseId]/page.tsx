import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { z } from 'zod';

import { requireClient } from '@/features/auth/server/guards';
import { PurchaseView } from '@/features/credits/views/purchase-view';
import type { Locale } from '@/i18n/routing';
import { HydrateClient, prefetch, trpc } from '@/trpc/server';

type Params = Promise<{ locale: Locale; purchaseId: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Credits.purchase' });
  return { title: t('metaTitle'), robots: { index: false } };
}

// Where SasPay brings the payer back; only the buyer's own purchase is shown (credits.purchase).
export default async function Page({ params }: { params: Params }) {
  const { locale, purchaseId } = await params;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(purchaseId).success) notFound();
  await requireClient({ locale, dashboardPath: '/credits', next: `/mon-espace/credits/achat/${purchaseId}` });
  prefetch(trpc.credits.purchase.queryOptions({ purchaseId }));
  return (
    <HydrateClient>
      <PurchaseView purchaseId={purchaseId} />
    </HydrateClient>
  );
}

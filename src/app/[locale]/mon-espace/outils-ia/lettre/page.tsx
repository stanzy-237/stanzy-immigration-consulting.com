import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireSession } from '@/features/auth/server/guards';
import { letterRefInput } from '@/features/loe/lib/loe-letter';
import { LoeNewView } from '@/features/loe/views/loe-view';
import type { LocaleParams } from '@/i18n/routing';
import { HydrateClient, prefetch, trpc } from '@/trpc/server';

export async function generateMetadata({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'LoeLetter' });
  return { title: t('metaTitle'), robots: { index: false } };
}

/**
 * A new Lettre explicative; `?depuis=` starts it again from a failed letter's
 * text (owner-scoped in loe.get: another Account's id is NOT_FOUND).
 */
export default async function Page({ params, searchParams }: { params: LocaleParams; searchParams: Promise<{ depuis?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { depuis } = await searchParams;
  const from = letterRefInput.safeParse({ letterId: depuis }).success ? depuis! : null;
  await requireSession({ locale, next: '/mon-espace/outils-ia/lettre' });
  prefetch(trpc.loe.list.queryOptions());
  // Known before the first « Rédiger »: the AI notice, the cost and the balance.
  prefetch(trpc.ai.status.queryOptions());
  prefetch(trpc.credits.offer.queryOptions());
  prefetch(trpc.credits.balance.queryOptions());
  if (from) prefetch(trpc.loe.get.queryOptions({ letterId: from }));
  return (
    <HydrateClient>
      <LoeNewView from={from} />
    </HydrateClient>
  );
}

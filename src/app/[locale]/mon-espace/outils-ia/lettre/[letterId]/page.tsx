import { getTranslations, setRequestLocale } from 'next-intl/server';

import { documentPath } from '@/features/ai/lib/limits';
import { requireSession } from '@/features/auth/server/guards';
import { LOE_NEW_PATH } from '@/features/loe/lib/loe-letter';
import { LoeLetterView } from '@/features/loe/views/loe-view';
import { redirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { getQueryClient, HydrateClient, prefetch, trpc } from '@/trpc/server';

type Params = Promise<{ locale: Locale; letterId: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'LoeLetter' });
  return { title: t('metaTitle'), robots: { index: false } };
}

/**
 * One letter, owner-scoped in loe.get: being written or failed here; written,
 * it opens in the editor. Another Account's letter goes back to a new one.
 */
export default async function Page({ params }: { params: Params }) {
  const { locale, letterId } = await params;
  setRequestLocale(locale);
  await requireSession({ locale, next: `/mon-espace/outils-ia/lettre/${letterId}` });
  const queryClient = getQueryClient();
  const letter = await queryClient.fetchQuery(trpc.loe.get.queryOptions({ letterId })).catch(() => null);
  if (!letter) return redirect({ href: LOE_NEW_PATH, locale });
  if (letter.status === 'SUCCEEDED' && letter.documentId) return redirect({ href: documentPath(letter.documentId), locale });
  prefetch(trpc.loe.list.queryOptions());
  return (
    <HydrateClient>
      <LoeLetterView letterId={letterId} />
    </HydrateClient>
  );
}

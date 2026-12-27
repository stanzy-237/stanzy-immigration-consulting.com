import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireSession } from '@/features/auth/server/guards';
import { CnpThreadView } from '@/features/cnp/views/cnp-thread-view';
import type { Locale } from '@/i18n/routing';
import { HydrateClient, prefetch, trpc } from '@/trpc/server';

type Params = Promise<{ locale: Locale; threadId: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'CnpThread' });
  return { title: t('metaTitle'), robots: { index: false } };
}

// Only the signed-in Account's job (owner-scoped in cnp.threads.get).
export default async function Page({ params }: { params: Params }) {
  const { locale, threadId } = await params;
  setRequestLocale(locale);
  await requireSession({ locale, next: `/mon-espace/outils-ia/cnp/${threadId}` });
  prefetch(trpc.cnp.threads.get.queryOptions({ threadId }));
  prefetch(trpc.cnp.threads.list.queryOptions());
  // Known before the first « Envoyer »: the AI notice is asked only when it is missing.
  prefetch(trpc.ai.status.queryOptions());
  return (
    <HydrateClient>
      <CnpThreadView threadId={threadId} />
    </HydrateClient>
  );
}

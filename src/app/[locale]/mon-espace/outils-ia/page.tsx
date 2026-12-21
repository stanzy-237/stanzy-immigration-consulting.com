import { getTranslations, setRequestLocale } from 'next-intl/server';

import { AiDocumentsView } from '@/features/ai/views/ai-documents-view';
import { requireSession } from '@/features/auth/server/guards';
import type { LocaleParams } from '@/i18n/routing';
import { HydrateClient, prefetch, trpc } from '@/trpc/server';

export async function generateMetadata({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'AiDocuments' });
  return { title: t('metaTitle'), robots: { index: false } };
}

// Only the signed-in Account's documents (owner-scoped in ai.documents.list).
export default async function Page({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireSession({ locale, next: '/mon-espace/outils-ia' });
  prefetch(trpc.ai.documents.list.queryOptions());
  return (
    <HydrateClient>
      <AiDocumentsView />
    </HydrateClient>
  );
}

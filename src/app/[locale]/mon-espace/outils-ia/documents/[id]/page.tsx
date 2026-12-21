import { getTranslations, setRequestLocale } from 'next-intl/server';

import { AiEditorView } from '@/features/ai/views/ai-editor-view';
import { requireSession } from '@/features/auth/server/guards';
import type { Locale } from '@/i18n/routing';
import { HydrateClient, prefetch, trpc } from '@/trpc/server';

type Params = Promise<{ locale: Locale; id: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'AiEditor' });
  return { title: t('metaTitle'), robots: { index: false } };
}

// The document is read owner-scoped (ai.documents.get): another Account's id is NOT_FOUND.
export default async function Page({ params }: { params: Params }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  await requireSession({ locale, next: `/mon-espace/outils-ia/documents/${encodeURIComponent(id)}` });
  prefetch(trpc.ai.documents.get.queryOptions({ id }));
  return (
    <HydrateClient>
      <AiEditorView id={id} />
    </HydrateClient>
  );
}

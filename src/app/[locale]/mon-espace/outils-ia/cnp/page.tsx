import { TRPCError } from '@trpc/server';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireSession } from '@/features/auth/server/guards';
import { cnpCode, cnpThreadPath } from '@/features/cnp/lib/cnp-thread';
import { CnpNewThreadView } from '@/features/cnp/views/cnp-thread-view';
import { redirect } from '@/i18n/navigation';
import type { LocaleParams } from '@/i18n/routing';
import { getQueryClient, HydrateClient, prefetch, publicTrpc, trpc } from '@/trpc/server';

export async function generateMetadata({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'CnpThread' });
  return { title: t('metaTitle'), robots: { index: false } };
}

/**
 * A new job under `?code=` (from a record's « Rédiger mes tâches »); without
 * one, the Account's latest job, or the Recherche CNP to pick a code.
 */
export default async function Page({ params, searchParams }: { params: LocaleParams; searchParams: Promise<{ code?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { code } = await searchParams;
  const valid = cnpCode.safeParse(code).success ? code! : null;
  await requireSession({ locale, next: valid ? `/mon-espace/outils-ia/cnp?code=${valid}` : '/mon-espace/outils-ia/cnp' });

  const queryClient = getQueryClient();
  if (!valid) {
    const { threads } = await queryClient.fetchQuery(trpc.cnp.threads.list.queryOptions());
    return redirect({ href: threads[0] ? cnpThreadPath(threads[0].id) : '/outils/cnp', locale });
  }
  const record = await queryClient.fetchQuery(publicTrpc.cnp.record.queryOptions({ code: valid, locale: locale === 'en' ? 'en' : 'fr' })).catch((error: unknown) => {
    if (error instanceof TRPCError && error.code === 'NOT_FOUND') return null;
    throw error;
  });
  if (!record) return redirect({ href: '/outils/cnp', locale });
  prefetch(trpc.cnp.threads.list.queryOptions());
  // Known before the first « Envoyer »: the AI notice is asked only when it is missing.
  prefetch(trpc.ai.status.queryOptions());
  return (
    <HydrateClient>
      <CnpNewThreadView pinned={{ code: record.code, title: record.title, teer: record.teer }} />
    </HydrateClient>
  );
}

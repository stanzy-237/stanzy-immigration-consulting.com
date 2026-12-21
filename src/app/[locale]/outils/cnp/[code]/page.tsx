import { TRPCError } from '@trpc/server';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { CnpView } from '@/features/cnp/views/cnp-view';
import { cnpPageTitle } from '@/features/cnp/lib/cnp-search';
import type { Locale } from '@/i18n/routing';
import { shareMetadata } from '@/lib/share-metadata';
import { getQueryClient, HydrateClient, publicTrpc } from '@/trpc/server';

type Params = Promise<{ locale: string; code: string }>;

// One static page per code, made on its first visit and kept a day (the list changes once a version).
export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

/**
 * The code's record, or null when it isn't a CNP 2021 code. Any other error
 * (the database down) is thrown, so it is never kept as a 404.
 */
async function loadRecord(locale: string, code: string) {
  if (!/^\d{5}$/.test(code)) return null;
  const lang: Locale = locale === 'en' ? 'en' : 'fr';
  try {
    return await getQueryClient().fetchQuery(publicTrpc.cnp.record.queryOptions({ code, locale: lang }));
  } catch (error) {
    if (error instanceof TRPCError && error.code === 'NOT_FOUND') return null;
    throw error;
  }
}

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, code } = await params;
  const record = await loadRecord(locale, code);
  if (!record) return {};
  const t = await getTranslations({ locale, namespace: 'Cnp' });
  const short = cnpPageTitle(code, record.title);
  return shareMetadata({
    locale,
    path: `/outils/cnp/${code}`,
    card: 'cnp',
    // Titles run 30 to 60 characters: a short one (« CNP 00010 · Legislators ») says what the page gives.
    title: short.length < 30 ? `${short} · ${t('titleSuffix')}` : short,
    description: t('codeMetaDescription', { code, teer: record.teer }),
  });
}

export default async function Page({ params }: { params: Params }) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  if (!(await loadRecord(locale, code))) notFound();
  return (
    <HydrateClient>
      <CnpView code={code} />
    </HydrateClient>
  );
}

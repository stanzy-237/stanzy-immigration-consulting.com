import { getTranslations, setRequestLocale } from 'next-intl/server';

import { CnpView } from '@/features/cnp/views/cnp-view';
import type { LocaleParams } from '@/i18n/routing';
import { shareMetadata } from '@/lib/share-metadata';

export async function generateMetadata({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Cnp' });
  return shareMetadata({ locale, path: '/outils/cnp', card: 'cnp', title: t('metaTitle'), description: t('metaDescription') });
}

export default async function Page({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CnpView />;
}

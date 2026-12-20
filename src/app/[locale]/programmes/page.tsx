import { getTranslations, setRequestLocale } from 'next-intl/server';

import { ProgrammesView } from '@/features/programmes/views/programmes-view';
import type { LocaleParams } from '@/i18n/routing';
import { shareMetadata } from '@/lib/share-metadata';

export async function generateMetadata({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Programmes.Hub' });
  return shareMetadata({ locale, path: '/programmes', card: 'programmes', title: t('metaTitle'), description: t('metaDescription') });
}

export default async function Page({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ProgrammesView />;
}

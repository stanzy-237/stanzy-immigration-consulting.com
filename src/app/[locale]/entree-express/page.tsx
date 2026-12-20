import { getTranslations, setRequestLocale } from 'next-intl/server';

import { ExpressEntryView } from '@/features/programmes/views/express-entry-view';
import type { LocaleParams } from '@/i18n/routing';
import { shareMetadata } from '@/lib/share-metadata';

export async function generateMetadata({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Programmes.ExpressEntry' });
  return shareMetadata({ locale, path: '/entree-express', card: 'entree-express', title: t('metaTitle'), description: t('metaDescription') });
}

export default async function Page({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ExpressEntryView />;
}

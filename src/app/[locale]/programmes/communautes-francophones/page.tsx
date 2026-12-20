import { getTranslations, setRequestLocale } from 'next-intl/server';

import { CommunityProgrammeView } from '@/features/programmes/views/community-programme-view';
import type { LocaleParams } from '@/i18n/routing';
import { shareMetadata } from '@/lib/share-metadata';

export async function generateMetadata({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Programmes.francophone' });
  return shareMetadata({ locale, path: '/programmes/communautes-francophones', card: 'communautes-francophones', title: t('metaTitle'), description: t('metaDescription') });
}

export default async function Page({ params }: { params: LocaleParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CommunityProgrammeView programme="francophone" />;
}

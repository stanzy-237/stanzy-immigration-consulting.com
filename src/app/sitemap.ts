import type { MetadataRoute } from 'next';

import { siteUrl } from '@/lib/site-url';
import { getSitemapArticles } from '@/features/blog/server/blog-pages';
import { routing } from '@/i18n/routing';
import { getCnpCodes } from '@/features/cnp/server/cnp-pages';

/** The public pages, in every language, and each published Article at its own language's address. */
const PAGES = [
  '',
  '/blog',
  '/contact',
  '/services',
  '/outils',
  '/entree-express',
  '/programmes',
  '/programmes/communautes-rurales',
  '/programmes/communautes-francophones',
  '/outils/crs',
  '/outils/67-points',
  '/outils/nclc-clb',
  '/outils/dernier-tirage',
  '/outils/prochain-tirage',
  '/outils/compte-a-rebours-ita',
  '/outils/budget',
  '/outils/checklist',
  '/outils/pdf',
  '/outils/cnp',
  '/services/consultation',
  '/services/accompagnement',
];

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [articles, cnpCodes] = await Promise.all([getSitemapArticles(), getCnpCodes()]);
  return [
    ...routing.locales.flatMap((locale) => PAGES.map((path) => ({ url: `${base}/${locale}${path}` }))),
    // One page per CNP 2021 code (#197).
    ...routing.locales.flatMap((locale) => cnpCodes.map((code) => ({ url: `${base}/${locale}/outils/cnp/${code}` }))),
    ...articles.map((article) => ({
      url: `${base}/${article.locale}/blog/${article.slug}`,
      lastModified: new Date(article.updatedAt),
    })),
  ];
}

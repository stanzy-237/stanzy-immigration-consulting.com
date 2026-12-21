import { unstable_cache } from 'next/cache';

import { prisma } from '@/server/db/client';

/** Every CNP 2021 code, for the sitemap; kept a day (the list changes once a version). */
export const getCnpCodes = unstable_cache(
  async (): Promise<string[]> => {
    const rows = await prisma.cnpUnitGroup.findMany({ select: { code: true }, orderBy: { code: 'asc' } });
    return rows.map((row) => row.code);
  },
  ['cnp-codes'],
  { revalidate: 86400 },
);

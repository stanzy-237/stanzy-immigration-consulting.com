// Loads the official CNP 2021 list into the database (#197).
//
//   node scripts/import-cnp.ts <elements-en.csv> <elements-fr.csv>
//
// The two files are Statistique Canada's « Éléments » CSVs (URLs in
// CNP_ELEMENTS_URL). Writes to the DATABASE_URL in the environment: the
// whole list is replaced in one transaction, so a failed run changes nothing.
import { readFileSync } from 'node:fs';

import { PrismaClient } from '@prisma/client';

import { buildCnpImport, parseCnpElements } from '../src/features/cnp/lib/cnp-elements.ts';

const [enPath, frPath] = process.argv.slice(2);
if (!enPath || !frPath) {
  console.error('Usage: node scripts/import-cnp.ts <elements-en.csv> <elements-fr.csv>');
  process.exit(1);
}

const rows = buildCnpImport({
  en: parseCnpElements(readFileSync(enPath, 'utf8')),
  fr: parseCnpElements(readFileSync(frPath, 'utf8')),
});

const prisma = new PrismaClient();
const CHUNK = 5000;
try {
  await prisma.$transaction(
    async (tx) => {
      await tx.cnpUnitGroup.deleteMany();
      await tx.cnpUnitGroup.createMany({ data: rows.unitGroups });
      for (let i = 0; i < rows.terms.length; i += CHUNK) {
        await tx.cnpTerm.createMany({ data: rows.terms.slice(i, i + CHUNK) });
      }
      for (let i = 0; i < rows.elements.length; i += CHUNK) {
        await tx.cnpElement.createMany({ data: rows.elements.slice(i, i + CHUNK) });
      }
    },
    { timeout: 300_000 },
  );
  console.log(`CNP: ${rows.unitGroups.length} codes, ${rows.terms.length} titles, ${rows.elements.length} lines.`);
} finally {
  await prisma.$disconnect();
}

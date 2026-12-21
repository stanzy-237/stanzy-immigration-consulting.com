import { describe, expect, it } from 'vitest';

import { buildCnpImport, normalizeCnpText, parseCnpElements, parseCsv, teerOf } from '@/features/cnp/lib/cnp-elements';

// The real files' shape: BOM, header, a heading row at another level, quoted text.
const EN = `﻿Level,Code - NOC 2021 V1.0,Class title,Element Type Label English,Element Description English
4,3310,Assisting occupations in support of health services,Illustrative example(s),ignored
5,33102,"Nurse aides, orderlies and patient service associates",Illustrative example(s),nurse aide 
5,33102,"Nurse aides, orderlies and patient service associates",All examples,nurse aide 
5,33102,"Nurse aides, orderlies and patient service associates",All examples,hospital porter 
5,33102,"Nurse aides, orderlies and patient service associates",Main duties,This group performs some or all of the following duties: 
5,33102,"Nurse aides, orderlies and patient service associates",Main duties,"Answer call signals; make ""beds"""
5,33102,"Nurse aides, orderlies and patient service associates",Employment requirements,Some secondary school education 
`;
const FR = `﻿Niveau,Code de la CNP v1.0,Titres de classes,Nom du type d’élément Français,Description d’élément Français
5,33102,Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires,Exemple(s) illustratif(s),aide-soignant/aide-soignante 
5,33102,Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires,Tous les exemples,porteur/porteuse d'hôpital 
5,33102,Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires,Fonctions principales,répondre aux appels 
5,33102,Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires,Conditions d'accès à la profession,Quelques années d'études secondaires 
`;

describe('parseCsv', () => {
  it('reads quoted commas, doubled quotes and line breaks', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n"two\nlines",x\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['two\nlines', 'x'],
    ]);
  });
});

describe('parseCnpElements', () => {
  it('keeps unit groups only, with their examples and lines in order', () => {
    const [group] = parseCnpElements(EN);
    expect(group.code).toBe('33102');
    expect(group.title).toBe('Nurse aides, orderlies and patient service associates');
    expect(group.terms).toEqual([
      { kind: 'ILLUSTRATIVE', text: 'nurse aide' },
      { kind: 'EXAMPLE', text: 'nurse aide' },
      { kind: 'EXAMPLE', text: 'hospital porter' },
    ]);
    expect(group.elements.map((e) => e.kind)).toEqual(['MAIN_DUTY', 'MAIN_DUTY', 'EMPLOYMENT_REQUIREMENT']);
    expect(group.elements[1].text).toBe('Answer call signals; make "beds"');
  });

  it('reads the French labels', () => {
    const [group] = parseCnpElements(FR);
    expect(group.elements.map((e) => e.kind)).toEqual(['MAIN_DUTY', 'EMPLOYMENT_REQUIREMENT']);
  });

  it('refuses a file it does not know, so nothing half-imports', () => {
    expect(() => parseCnpElements('Code,Title\n1,x\n')).toThrow('unexpected header');
    expect(() => parseCnpElements(EN.replace('Main duties', 'Duties (new)'))).toThrow('unknown type');
  });
});

describe('buildCnpImport', () => {
  const rows = buildCnpImport({ en: parseCnpElements(EN), fr: parseCnpElements(FR) });

  it('merges both languages into one code with its TEER', () => {
    expect(rows.unitGroups).toEqual([
      {
        code: '33102',
        teer: 3,
        titleFr: 'Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires',
        titleEn: 'Nurse aides, orderlies and patient service associates',
        version: 'CNP 2021 v1.0',
      },
    ]);
  });

  it('keeps each title once per language, illustrative first, searchable', () => {
    const en = rows.terms.filter((t) => t.locale === 'en');
    expect(en.map((t) => [t.kind, t.text])).toEqual([
      ['TITLE', 'Nurse aides, orderlies and patient service associates'],
      ['ILLUSTRATIVE', 'nurse aide'],
      ['EXAMPLE', 'hospital porter'],
    ]);
    expect(rows.terms.find((t) => t.text.startsWith('aide-soignant'))?.normalized).toBe('aide soignant aide soignante');
  });

  it('numbers the lines per kind', () => {
    const duties = rows.elements.filter((e) => e.locale === 'en' && e.kind === 'MAIN_DUTY');
    expect(duties.map((e) => e.position)).toEqual([0, 1]);
  });

  it('refuses files that do not list the same codes', () => {
    expect(() => buildCnpImport({ en: parseCnpElements(EN), fr: [] })).toThrow('one language only: 33102');
  });
});

describe('teerOf and normalizeCnpText', () => {
  it('reads the TEER from the second digit', () => {
    expect(teerOf('33102')).toBe(3);
    expect(teerOf('00010')).toBe(0);
  });

  it('drops accents, case and punctuation', () => {
    expect(normalizeCnpText('  Préposé/Préposée aux bénéficiaires - secteur médical ')).toBe(
      'prepose preposee aux beneficiaires secteur medical',
    );
  });
});

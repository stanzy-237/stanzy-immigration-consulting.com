import { describe, expect, it } from 'vitest';

import { codePrefix, officialCnpUrl, queryWords, rankCnpHits, type CnpTermHit } from '@/features/cnp/lib/cnp-search';
import { normalizeCnpText } from '@/features/cnp/lib/cnp-elements';

const hit = (code: string, locale: string, kind: CnpTermHit['kind'], text: string): CnpTermHit => ({
  code,
  locale,
  kind,
  text,
  normalized: normalizeCnpText(text),
});

describe('queryWords and codePrefix', () => {
  it('splits a title into search words', () => {
    expect(queryWords('Aide-soignante ')).toEqual(['aide', 'soignante']);
    expect(queryWords('a b c d e f g h')).toHaveLength(6);
  });

  it('treats digits as a code', () => {
    expect(codePrefix('33102')).toBe('33102');
    expect(codePrefix(' 331 ')).toBe('331');
    expect(codePrefix('331020')).toBeNull();
    expect(codePrefix('aide 33')).toBeNull();
  });
});

describe('rankCnpHits', () => {
  it('keeps one row per code, the exact example first', () => {
    const ranked = rankCnpHits(
      [
        hit('44101', 'fr', 'EXAMPLE', 'aide-soignant/aide-soignante à domicile'),
        hit('33102', 'fr', 'ILLUSTRATIVE', 'aide-soignant/aide-soignante'),
        hit('33102', 'fr', 'EXAMPLE', 'aide-soignant résident/aide-soignante résidente'),
      ],
      'aide soignant aide soignante',
      'fr',
      20,
    );
    expect(ranked).toEqual([
      { code: '33102', matched: 'aide-soignant/aide-soignante' },
      { code: '44101', matched: 'aide-soignant/aide-soignante à domicile' },
    ]);
  });

  it('prefers a code’s own title, says nothing matched beside it, and cuts at the limit', () => {
    const ranked = rankCnpHits(
      [hit('21231', 'en', 'EXAMPLE', 'software developer'), hit('21232', 'en', 'TITLE', 'Software developers and programmers')],
      'software',
      'en',
      1,
    );
    expect(ranked).toEqual([{ code: '21232', matched: null }]);
  });
});

describe('officialCnpUrl', () => {
  it('links the record in the visitor’s language', () => {
    expect(officialCnpUrl('33102', 'fr')).toBe(
      'https://noc.esdc.gc.ca/Structure/NocProfile?code=33102&version=2021.0&GoCTemplateCulture=fr-CA',
    );
    expect(officialCnpUrl('33102', 'en')).toContain('GoCTemplateCulture=en-CA');
  });
});

import { describe, expect, it } from 'vitest';

import { CNP_CATEGORIES, cnpCategories, isFstTrade } from '@/features/cnp/lib/cnp-programs';

describe('cnpCategories', () => {
  it('finds the health category for an aide-soignant', () => {
    expect(cnpCategories('33102')).toEqual(['healthcare']);
  });

  it('lists a physician in both health and physicians', () => {
    expect(cnpCategories('31102')).toEqual(['healthcare', 'physicians']);
  });

  it('returns nothing for a code in no list', () => {
    expect(cnpCategories('11100')).toEqual([]);
  });

  it('keeps every listed code a five-digit CNP 2021 code', () => {
    for (const codes of Object.values(CNP_CATEGORIES)) {
      for (const code of codes) expect(code).toMatch(/^\d{5}$/);
    }
  });
});

describe('isFstTrade', () => {
  it.each([
    ['72310', true], // carpenters, major 72
    ['72600', false], // sub-major 726 excluded
    ['73300', true],
    ['82020', true],
    ['83100', true],
    ['92100', true],
    ['93100', true],
    ['93200', false], // sub-major 932 excluded
    ['63200', true], // minor group 6320 (cooks)
    ['63202', true],
    ['62200', true], // chefs
    ['62100', false],
    ['33102', false],
    ['7231', false],
  ])('%s → %s', (code, expected) => {
    expect(isFstTrade(code)).toBe(expected);
  });
});

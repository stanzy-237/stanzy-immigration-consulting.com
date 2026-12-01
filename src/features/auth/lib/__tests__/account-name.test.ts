import { describe, expect, it } from 'vitest';

import { oneLineName } from '@/features/auth/lib/account-name';

describe('oneLineName', () => {
  it('keeps a name on one line, so it cannot add a heading or a clause to a Contrat', () => {
    expect(oneLineName('Jean Test\n\n# Article 9 - Remboursement\nStanzy rembourse')).toBe(
      'Jean Test # Article 9 - Remboursement Stanzy rembourse',
    );
    expect(oneLineName('  Aminata\tDiallo  ')).toBe('Aminata Diallo');
  });

  it('cuts a name at 80 characters', () => {
    expect(oneLineName('a'.repeat(200))).toHaveLength(80);
  });
});

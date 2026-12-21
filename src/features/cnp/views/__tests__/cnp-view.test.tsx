// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { authClient } from '@/features/auth/lib/auth-client';
import { navigationMock, withIntl } from '@/features/auth/views/__tests__/test-utils';
import type { CnpRecord, CnpSearchResult } from '@/features/cnp/server/cnp-router';
import { CnpView } from '@/features/cnp/views/cnp-view';
import { createTestTRPC } from '@/trpc/__tests__/test-utils';

/** Seam: the Recherche CNP pages as a visitor uses them, answered by fixture data. */
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...navigationMock,
}));
vi.mock('@/features/auth/lib/auth-client', () => ({ authClient: { useSession: vi.fn(), signOut: vi.fn() } }));

const RESULTS: CnpSearchResult[] = [
  { code: '33102', teer: 3, title: 'Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires', matched: 'aide-soignant/aide-soignante' },
  { code: '44101', teer: 4, title: 'Aides de maintien à domicile', matched: null },
];

const RECORD: CnpRecord = {
  code: '33102',
  teer: 3,
  title: 'Aides-infirmiers/aides-infirmières et préposés/préposées aux bénéficiaires',
  version: 'CNP 2021 v1.0',
  expressEntrySkilled: true,
  examples: ['aide-soignant/aide-soignante', 'préposé/préposée aux bénéficiaires'],
  mainDuties: ['Ce groupe exerce une partie ou l’ensemble des fonctions suivantes :', 'répondre aux appels', 'faire les lits'],
  employmentRequirements: [],
  additionalInformation: [],
  exclusions: [],
  officialUrl: 'https://noc.esdc.gc.ca/Structure/NocProfile?code=33102&version=2021.0&GoCTemplateCulture=fr-CA',
};

beforeEach(() => {
  vi.mocked(authClient.useSession).mockReturnValue({ data: null, isPending: false } as never);
  window.history.replaceState(null, '', '/fr/outils/cnp');
});

afterEach(() => vi.useRealTimers());

function renderView(code?: string) {
  const search = vi.fn((input: { query: string }) => (input.query === 'zzz' ? [] : RESULTS));
  const { trpc, queryClient, wrap } = createTestTRPC({ 'cnp.search': search, 'cnp.record': () => RECORD });
  if (code) queryClient.setQueryData(trpc.cnp.record.queryKey({ code, locale: 'fr' }), RECORD);
  const view = render(withIntl(wrap(<CnpView code={code} />)));
  return { ...view, search };
}

describe('CnpView, the search', () => {
  it('has one H1 and finds codes as the visitor types, each linking to its page', async () => {
    const { search } = renderView();
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Trouvez votre code CNP']);

    fireEvent.change(screen.getByLabelText('Titre d’emploi ou code CNP'), { target: { value: 'aide-soignante' } });
    const first = await screen.findByRole('link', { name: /33102/ });
    expect(first).toHaveAttribute('href', '/outils/cnp/33102?q=aide-soignante');
    expect(within(first).getByText('Titre trouvé : aide-soignant/aide-soignante')).toBeInTheDocument();
    expect(screen.getByText('2 résultats')).toBeInTheDocument();
    expect(search).toHaveBeenCalledWith({ query: 'aide-soignante', locale: 'fr' });
    expect(window.location.search).toBe('?q=aide-soignante');
  });

  it('says so when nothing matches', async () => {
    renderView();
    fireEvent.change(screen.getByLabelText('Titre d’emploi ou code CNP'), { target: { value: 'zzz' } });
    expect(await screen.findByText(/Aucun code pour/)).toBeInTheDocument();
  });

  it('picks up the query from the address', async () => {
    window.history.replaceState(null, '', '/fr/outils/cnp?q=aide-soignante');
    renderView();
    expect(await screen.findByRole('link', { name: /44101/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Titre d’emploi ou code CNP')).toHaveValue('aide-soignante');
  });

  it('is accessible', async () => {
    const { container } = renderView();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('CnpView, a code’s page', () => {
  it('shows the record with the code’s title as the only H1', () => {
    renderView('33102');
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([RECORD.title]);
    expect(screen.getAllByText('TEER 3').length).toBeGreaterThan(0);
    expect(screen.getByText('Admissible Entrée express')).toBeInTheDocument();
    expect(screen.getByText('Ce groupe exerce une partie ou l’ensemble des fonctions suivantes :')).toBeInTheDocument();
    const duties = screen.getByRole('heading', { name: 'Tâches principales (officielles)' }).closest('section')!;
    expect(within(duties).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['répondre aux appels', 'faire les lits']);
    expect(screen.getByRole('link', { name: /Fiche officielle \(Canada\.ca\)/ })).toHaveAttribute('href', RECORD.officialUrl);
  });

  it('says when a job does not count for Entrée express', () => {
    const { trpc, queryClient, wrap } = createTestTRPC({});
    const record = { ...RECORD, code: '44101', teer: 4, expressEntrySkilled: false };
    queryClient.setQueryData(trpc.cnp.record.queryKey({ code: '44101', locale: 'fr' }), record);
    render(withIntl(wrap(<CnpView code="44101" />)));
    expect(screen.getByText('Hors Entrée express (TEER 4 ou 5)')).toBeInTheDocument();
  });

  it('links back to the results it came from on a phone', async () => {
    window.history.replaceState(null, '', '/fr/outils/cnp/33102?q=aide-soignante');
    renderView('33102');
    expect(await screen.findByRole('link', { name: 'Retour aux résultats' })).toHaveAttribute('href', '/outils/cnp?q=aide-soignante');
  });
});

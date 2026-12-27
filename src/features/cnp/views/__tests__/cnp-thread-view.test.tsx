// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { authClient } from '@/features/auth/lib/auth-client';
import { router, withIntl } from '@/features/auth/views/__tests__/test-utils';
import { CnpNewThreadView, CnpThreadView } from '@/features/cnp/views/cnp-thread-view';
import { createTestTRPC } from '@/trpc/__tests__/test-utils';

/** Seam: the Fil CNP, answered by fixture data. */
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...(await import('@/features/auth/views/__tests__/test-utils')).navigationMock,
}));
vi.mock('@/features/auth/lib/auth-client', () => ({ authClient: { useSession: vi.fn(), signOut: vi.fn() } }));

beforeEach(() => {
  vi.mocked(authClient.useSession).mockReturnValue({ data: null, isPending: false } as never);
  window.history.replaceState(null, '', '/fr/mon-espace/outils-ia/cnp');
  router.replace.mockClear();
});

const LIST = { threads: [{ id: 'th_1', code: '33102', employer: 'Clinique de l’Espérance SARL', roundsLeft: 2, started: true, complete: false, updatedAt: new Date() }] };

const THREAD = {
  id: 'th_1',
  code: '33102',
  teer: 3,
  titleFr: 'Aides-soignants',
  titleEn: 'Nurse aides',
  employment: 'CURRENT' as const,
  income: false,
  english: false,
  roundsLeft: 2,
  facts: [{ key: 'employer' as const, value: 'Clinique de l’Espérance SARL', source: 'document' as const }],
  missing: ['address', 'salary'] as const,
  messages: [
    { id: 'm_1', role: 'USER' as const, status: 'SUCCEEDED', user: { text: 'Aide-soignante de nuit.', files: ['fiche-de-poste.pdf'] }, round: null },
    {
      id: 'm_2',
      role: 'ASSISTANT' as const,
      status: 'SUCCEEDED',
      user: null,
      round: { documents: 1, found: [{ key: 'employer' as const, value: 'Clinique de l’Espérance SARL', source: 'document' as const }], missing: ['address', 'salary'] },
    },
  ],
};

describe('CnpThreadView', () => {
  function renderThread(handlers: Record<string, (input: never) => unknown> = {}) {
    const { trpc, queryClient, wrap } = createTestTRPC({ 'ai.status': () => ({ consented: true }), ...handlers });
    queryClient.setQueryData(trpc.cnp.threads.get.queryKey({ threadId: 'th_1' }), { ...THREAD, missing: [...THREAD.missing] } as never);
    queryClient.setQueryData(trpc.cnp.threads.list.queryKey(), LIST);
    queryClient.setQueryData(trpc.ai.status.queryKey(), { consented: true });
    render(withIntl(wrap(<CnpThreadView threadId="th_1" />)));
  }

  it('shows the messages, what was found, and asks only for what is missing', async () => {
    renderThread();
    expect(await screen.findByText('Aide-soignante de nuit.')).toBeInTheDocument();
    expect(screen.getByText('J’ai lu votre document. Voici ce que je retiens :')).toBeInTheDocument();
    expect(screen.getAllByText('Clinique de l’Espérance SARL').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Adresse')).toBeInTheDocument();
    expect(screen.getByLabelText('Salaire mensuel')).toBeInTheDocument();
    expect(screen.queryByLabelText('Heures par semaine')).not.toBeInTheDocument();
    // Part 2: no paid action yet.
    expect(screen.queryByText(/ cr\b/)).not.toBeInTheDocument();
  });

  it('saves the answers, with no round', async () => {
    const answer = vi.fn(() => ({ facts: [], missing: [] }));
    const ask = vi.fn();
    renderThread({ 'cnp.threads.answer': answer, 'cnp.threads.ask': ask });
    fireEvent.change(await screen.findByLabelText('Salaire mensuel'), { target: { value: '150 000 FCFA' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer mes réponses' }));
    await waitFor(() =>
      expect(answer).toHaveBeenCalledWith({
        threadId: 'th_1',
        answers: [
          { key: 'address', value: '' },
          { key: 'salary', value: '150 000 FCFA' },
        ],
      }),
    );
    expect(ask).not.toHaveBeenCalled();
  });

  it('sends a reply as a free round', async () => {
    const ask = vi.fn(() => ({ runId: 'run_1' }));
    renderThread({ 'cnp.threads.ask': ask });
    fireEvent.change(await screen.findByLabelText('Répondez ou ajoutez un document…'), { target: { value: 'Je travaille 42 h.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));
    await waitFor(() => expect(ask).toHaveBeenCalledWith({ threadId: 'th_1', text: 'Je travaille 42 h.', importIds: [] }));
  });
});

describe('CnpNewThreadView', () => {
  it('creates the job with its chips, then runs the first round', async () => {
    const create = vi.fn(() => ({ id: 'th_new' }));
    const ask = vi.fn(() => ({ runId: 'run_1' }));
    const { trpc, queryClient, wrap } = createTestTRPC({ 'ai.status': () => ({ consented: true }), 'cnp.threads.create': create, 'cnp.threads.ask': ask });
    queryClient.setQueryData(trpc.cnp.threads.list.queryKey(), { threads: [] });
    queryClient.setQueryData(trpc.ai.status.queryKey(), { consented: true });
    render(withIntl(wrap(<CnpNewThreadView pinned={{ code: '33102', title: 'Aides-soignants', teer: 3 }} />)));

    fireEvent.click(screen.getByRole('button', { name: 'Emploi passé' }));
    fireEvent.change(screen.getByLabelText('Décrivez votre poste : où, depuis quand, ce que vous faites…'), { target: { value: 'Aide-soignante.' } });
    const composer = screen.getByRole('group', { name: 'Cet emploi' }).parentElement!;
    fireEvent.click(within(composer).getAllByRole('button', { name: /Envoyer/ })[0]!);
    await waitFor(() => expect(create).toHaveBeenCalledWith({ code: '33102', employment: 'PAST', income: false, english: false }));
    await waitFor(() => expect(ask).toHaveBeenCalledWith({ threadId: 'th_new', text: 'Aide-soignante.', importIds: [] }));
    expect(router.replace).toHaveBeenCalledWith('/mon-espace/outils-ia/cnp/th_new');
  });
});

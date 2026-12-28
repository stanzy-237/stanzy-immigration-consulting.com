// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { authClient } from '@/features/auth/lib/auth-client';
import { router, withIntl } from '@/features/auth/views/__tests__/test-utils';
import { LoeLetterView, LoeNewView } from '@/features/loe/views/loe-view';
import { createTestTRPC } from '@/trpc/__tests__/test-utils';

/** Seam: the Lettre explicative screens, answered by fixture data. */
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...(await import('@/features/auth/views/__tests__/test-utils')).navigationMock,
}));
vi.mock('@/features/auth/lib/auth-client', () => ({ authClient: { useSession: vi.fn(), signOut: vi.fn() } }));

beforeEach(() => {
  vi.mocked(authClient.useSession).mockReturnValue({ data: null, isPending: false } as never);
  window.history.replaceState(null, '', '/fr/mon-espace/outils-ia/lettre');
  router.push.mockClear();
  router.replace.mockClear();
});

const LIST = {
  letters: [
    { id: 'l_run', status: 'RUNNING', language: 'fr', documentId: null, updatedAt: new Date(), title: null, caseTitle: null, excerpt: 'Refus visiteur en 2025' },
    { id: 'l_done', status: 'SUCCEEDED', language: 'fr', documentId: 'doc_1', updatedAt: new Date(), title: 'Permis d’études · Montréal', caseTitle: null, excerpt: null },
  ],
};

const LETTER = {
  id: 'l_run',
  status: 'RUNNING',
  action: 'LOE_DOCUMENTS',
  language: 'fr',
  request: { text: 'Refus visiteur en 2025. J’ai un CDI à Douala.', files: ['lettre-refus.pdf', 'cdi.pdf'] },
  notes: [],
  caseTitle: null,
  documentId: null,
  credits: 4,
  failureCode: null,
  createdAt: new Date(),
};

function setup(handlers: Record<string, (input: never) => unknown> = {}) {
  const { trpc, queryClient, wrap } = createTestTRPC({
    'ai.status': () => ({ consented: true }),
    'credits.offer': () => ({ packs: [], costs: [{ action: 'LOE_TEXT', credits: 2 }], last: null }),
    'credits.balance': () => ({ balance: 14 }),
    ...handlers,
  });
  queryClient.setQueryData(trpc.loe.list.queryKey(), LIST as never);
  queryClient.setQueryData(trpc.ai.status.queryKey(), { consented: true });
  queryClient.setQueryData(trpc.credits.offer.queryKey(), { packs: [], costs: [{ action: 'LOE_TEXT', credits: 2 }], last: null } as never);
  queryClient.setQueryData(trpc.credits.balance.queryKey(), { balance: 14 });
  return { trpc, queryClient, wrap };
}

describe('LoeNewView', () => {
  it('shows the cost and the balance before the click, and Récents', async () => {
    const { wrap } = setup();
    render(withIntl(wrap(<LoeNewView />)));
    expect(screen.getAllByText('Racontez votre situation').length).toBeGreaterThan(0);
    expect(screen.getAllByText((_, node) => node?.textContent === 'Rédaction · 2 cr · solde 14').length).toBeGreaterThan(0);
    // A written letter opens in the editor; one being written, here.
    expect((await screen.findAllByRole('link', { name: /Permis d’études · Montréal/ }))[0]).toHaveAttribute('href', expect.stringContaining('/mon-espace/outils-ia/documents/doc_1'));
    expect(screen.getAllByRole('link', { name: /Refus visiteur en 2025/ })[0]).toHaveAttribute('href', expect.stringContaining('/mon-espace/outils-ia/lettre/l_run'));
  });

  it('waits for enough text, then drafts in the page language and opens the letter', async () => {
    const draft = vi.fn(() => ({ letterId: 'l_new' }));
    const { wrap } = setup({ 'loe.draft': draft });
    render(withIntl(wrap(<LoeNewView />)));
    const button = screen.getByRole('button', { name: /Rédiger ma lettre/ });
    fireEvent.change(screen.getByLabelText('Expliquez votre situation en quelques lignes…'), { target: { value: 'Trop court' } });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Expliquez votre situation en quelques lignes…'), { target: { value: 'J’ai eu un refus de visa visiteur en 2025.' } });
    fireEvent.click(button);
    await waitFor(() => expect(draft).toHaveBeenCalledWith({ text: 'J’ai eu un refus de visa visiteur en 2025.', importIds: [], language: 'fr' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/mon-espace/outils-ia/lettre/l_new'));
  });

  it('says so when the balance is too low', async () => {
    const draft = vi.fn(() => {
      throw new Error('INSUFFICIENT_CREDITS');
    });
    const { wrap } = setup({ 'loe.draft': draft });
    render(withIntl(wrap(<LoeNewView />)));
    fireEvent.change(screen.getByLabelText('Expliquez votre situation en quelques lignes…'), { target: { value: 'J’ai eu un refus de visa visiteur en 2025.' } });
    fireEvent.click(screen.getByRole('button', { name: /Rédiger ma lettre/ }));
    await waitFor(() => expect(draft).toHaveBeenCalled());
    expect(router.push).not.toHaveBeenCalled();
  });

  it('« Écrire moi-même » opens a blank document, with no AI', async () => {
    const create = vi.fn(() => ({ id: 'doc_blank' }));
    const draft = vi.fn();
    const { wrap } = setup({ 'ai.documents.create': create, 'loe.draft': draft });
    render(withIntl(wrap(<LoeNewView />)));
    fireEvent.click(screen.getAllByRole('button', { name: /Écrire moi-même/ })[0]!);
    await waitFor(() => expect(create).toHaveBeenCalledWith({ title: 'Lettre explicative' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/mon-espace/outils-ia/documents/doc_blank'));
    expect(draft).not.toHaveBeenCalled();
  });

  it('starts again from a failed letter’s text', async () => {
    const { trpc, queryClient, wrap } = setup();
    queryClient.setQueryData(trpc.loe.get.queryKey({ letterId: 'l_failed' }), { ...LETTER, id: 'l_failed', status: 'FAILED' } as never);
    render(withIntl(wrap(<LoeNewView from="l_failed" />)));
    expect(await screen.findByDisplayValue('Refus visiteur en 2025. J’ai un CDI à Douala.')).toBeInTheDocument();
  });
});

describe('LoeLetterView', () => {
  it('shows the letter being written, and that the Client may leave', async () => {
    const { trpc, queryClient, wrap } = setup();
    queryClient.setQueryData(trpc.loe.get.queryKey({ letterId: 'l_run' }), LETTER as never);
    render(withIntl(wrap(<LoeLetterView letterId="l_run" />)));
    expect(await screen.findByText('Je rédige votre lettre…')).toBeInTheDocument();
    expect(screen.getByText('2 documents lus')).toBeInTheDocument();
    expect(screen.getByText(/Vous pouvez quitter/, { selector: 'span.max-md\\:hidden' })).toBeInTheDocument();
  });

  it('a failed letter says the credits came back and offers to start again', async () => {
    const { trpc, queryClient, wrap } = setup();
    queryClient.setQueryData(trpc.loe.get.queryKey({ letterId: 'l_run' }), { ...LETTER, status: 'FAILED', failureCode: 'model_error' } as never);
    render(withIntl(wrap(<LoeLetterView letterId="l_run" />)));
    expect(await screen.findByText('La rédaction n’a pas abouti')).toBeInTheDocument();
    expect(screen.getByText(/Vos 4 cr vous ont été rendus\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Réessayer' })).toHaveAttribute('href', expect.stringContaining('/mon-espace/outils-ia/lettre?depuis=l_run'));
  });

  it('a written letter opens in the editor', async () => {
    const { trpc, queryClient, wrap } = setup();
    queryClient.setQueryData(trpc.loe.get.queryKey({ letterId: 'l_run' }), { ...LETTER, status: 'SUCCEEDED', documentId: 'doc_9' } as never);
    render(withIntl(wrap(<LoeLetterView letterId="l_run" />)));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/mon-espace/outils-ia/documents/doc_9'));
  });
});

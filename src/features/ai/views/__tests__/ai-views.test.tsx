// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bodyFromText } from '@/features/ai/lib/document-body';
import { AiDocumentsView } from '@/features/ai/views/ai-documents-view';
import { AiEditorView } from '@/features/ai/views/ai-editor-view';
import { authClient } from '@/features/auth/lib/auth-client';
import { withIntl } from '@/features/auth/views/__tests__/test-utils';
import { createTestTRPC } from '@/trpc/__tests__/test-utils';

/** Seam: Mes documents and the editor, answered by fixture data. */
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...(await import('@/features/auth/views/__tests__/test-utils')).navigationMock,
}));
vi.mock('@/features/auth/lib/auth-client', () => ({ authClient: { useSession: vi.fn(), signOut: vi.fn() } }));

beforeEach(() => {
  vi.mocked(authClient.useSession).mockReturnValue({ data: null, isPending: false } as never);
  window.history.replaceState(null, '', '/fr/mon-espace/outils-ia');
});

const DOC = {
  id: 'doc_1',
  title: 'Lettre explicative',
  action: 'MANUAL' as const,
  content: 'Madame, Monsieur,\n\nJe vous écris pour ma demande.',
  body: bodyFromText('Madame, Monsieur,\n\nJe vous écris pour ma demande.'),
  retouchesUsed: 1,
  freeRetouchesLeft: 2,
  updatedAt: new Date('2026-12-20T10:00:00Z'),
};

describe('AiDocumentsView', () => {
  it('lists the documents, each opening in the editor, and makes a new one', async () => {
    const create = vi.fn(() => ({ id: 'doc_new' }));
    const { trpc, queryClient, wrap } = createTestTRPC({ 'ai.documents.create': create });
    queryClient.setQueryData(trpc.ai.documents.list.queryKey(), {
      documents: [{ id: 'doc_1', title: 'Lettre explicative', action: 'MANUAL', retouchesUsed: 1, updatedAt: DOC.updatedAt }],
    });
    render(withIntl(wrap(<AiDocumentsView />)));

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Lettre explicative/ })).toHaveAttribute('href', '/mon-espace/outils-ia/documents/doc_1');
    fireEvent.click(screen.getByRole('button', { name: 'Nouveau document' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ title: expect.any(String) }));
  });
});

describe('AiEditorView', () => {
  function renderEditor() {
    const save = vi.fn((input: unknown) => input);
    const { trpc, queryClient, wrap } = createTestTRPC({
      'ai.documents.save': save,
      'ai.status': () => ({ consented: true }),
      'credits.offer': () => ({ packs: [], costs: [], last: null }),
    });
    queryClient.setQueryData(trpc.ai.documents.get.queryKey({ id: 'doc_1' }), DOC);
    render(withIntl(wrap(<AiEditorView id="doc_1" />)));
    return { save };
  }

  it('shows the page with its formatting tools, and saves a new title with the body', async () => {
    const { save } = renderEditor();
    expect(await screen.findByText('Je vous écris pour ma demande.')).toBeInTheDocument();
    expect(screen.getByRole('toolbar', { name: 'Mise en forme' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Exporter/ }).length).toBeGreaterThan(0);

    const [title] = screen.getAllByLabelText('Titre du document');
    fireEvent.change(title!, { target: { value: 'Lettre · Permis d’études' } });
    await waitFor(() => expect(save).toHaveBeenCalled(), { timeout: 2000 });
    expect(save.mock.calls.at(-1)![0]).toMatchObject({ id: 'doc_1', title: 'Lettre · Permis d’études', body: { version: 1, doc: { type: 'doc' } } });
  });

  it('applies the font size to the whole document', async () => {
    renderEditor();
    await screen.findByText('Je vous écris pour ma demande.');
    const page = screen.getByRole('article');
    expect(page.style.fontSize).toBe('11pt');
    fireEvent.click(screen.getAllByRole('button', { name: 'Plus grand' })[0]!);
    expect(page.style.fontSize).toBe('12pt');
  });
});

describe('AiSpaceCard, in Mon espace', () => {
  it('leads to Mes documents and opens the last document', async () => {
    const { AiSpaceCard } = await import('@/features/ai/components/ai-space-card');
    const { trpc, queryClient, wrap } = createTestTRPC();
    queryClient.setQueryData(trpc.ai.documents.list.queryKey(), {
      documents: [{ id: 'doc_1', title: 'Lettre explicative', action: 'MANUAL', retouchesUsed: 0, updatedAt: DOC.updatedAt }],
    });
    render(withIntl(wrap(<AiSpaceCard />)));
    expect(screen.getByRole('heading', { level: 2, name: 'Outils IA' })).toBeInTheDocument();
    // The phone row and the computer button both lead to Mes documents.
    for (const link of screen.getAllByRole('link', { name: /Mes documents/ })) expect(link).toHaveAttribute('href', '/mon-espace/outils-ia');
    expect(screen.getByRole('link', { name: /^Lettre explicative/ })).toHaveAttribute('href', '/mon-espace/outils-ia/documents/doc_1');
  });
});

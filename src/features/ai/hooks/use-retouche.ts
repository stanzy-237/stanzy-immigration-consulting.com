'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Editor } from '@tiptap/core';
import type { Transaction } from '@tiptap/pm/state';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

import { toast } from '@/components/ui/toast';
import { selectionRange, textContent } from '@/features/ai/lib/editor-extensions';
import { AI_ERRORS } from '@/features/ai/lib/limits';
import { CREDIT_ERRORS } from '@/features/credits/lib/actions';
import { useTRPC } from '@/trpc/client';

/** How often a running Retouche is checked. */
const POLL_MS = 1000;

/**
 * « Retoucher » from the selection bubble (#196): the passage (one paragraph
 * at most) is saved first, rewritten in the background, then put in place of
 * the selection, with its formatting, if the Client hasn't edited it since.
 * The AI notice is asked once, before the first one.
 */
export function useRetouche({ documentId, editor, flush }: { documentId: string; editor: Editor | null; flush: () => Promise<boolean> }) {
  const t = useTranslations('AiEditor');
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [running, setRunning] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const alive = useRef(true);
  const status = useQuery(trpc.ai.status.queryOptions());
  const retouche = useMutation(trpc.ai.retouche.mutationOptions());
  const consent = useMutation(trpc.ai.consent.mutationOptions());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /** Waits for the run to end: checked every POLL_MS while it runs. */
  const settle = useCallback(
    async (runId: string) => {
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        if (!alive.current) return null;
        const data = await queryClient.fetchQuery({ ...trpc.ai.run.queryOptions({ runId }), staleTime: 0 }).catch(() => null);
        if (data && data.status !== 'RUNNING') return data;
      }
    },
    [queryClient, trpc],
  );

  const launch = useCallback(async (): Promise<void> => {
    if (!editor || running) return;
    const { from, to } = editor.state.selection;
    const range = selectionRange(editor.state.doc, from, to);
    if (!range) {
      toast.add({ title: t('retoucheOneParagraph'), type: 'info' });
      return;
    }
    if (!(await flush())) return;
    let runId: string;
    try {
      ({ runId } = await retouche.mutateAsync({ documentId, ...range }));
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message === AI_ERRORS.consent) setConsentOpen(true);
      else if (message.startsWith(CREDIT_ERRORS.INSUFFICIENT)) toast.add({ title: t('retoucheNoCredits'), type: 'warning' });
      else toast.add({ title: t(message === AI_ERRORS.stale ? 'retoucheChanged' : 'retoucheFailed'), type: 'error' });
      return;
    }

    // The selection moves with the edits made around it while the model writes.
    const where = { from, to };
    const follow = ({ transaction }: { transaction: Transaction }): void => {
      if (!transaction.docChanged) return;
      where.from = transaction.mapping.map(where.from, 1);
      where.to = transaction.mapping.map(where.to, -1);
    };
    editor.on('transaction', follow);
    setRunning(true);
    const data = await settle(runId);
    editor.off('transaction', follow);
    if (!alive.current || !data) return;
    setRunning(false);
    if (data.status === 'SUCCEEDED' && data.output) {
      if (editor.state.doc.textBetween(where.from, where.to, '\n', '\n') === range.passage) {
        const marks = editor.state.doc.nodeAt(where.from)?.marks.map((mark) => mark.toJSON()) ?? [];
        const content = textContent(data.output).map((node) => (node.type === 'text' && marks.length ? { ...node, marks } : node));
        editor.chain().focus().insertContentAt({ from: where.from, to: where.to }, content).run();
        toast.add({ title: t('retoucheDone'), type: 'success' });
      } else toast.add({ title: t('retoucheEdited'), type: 'warning' });
    } else toast.add({ title: t(data.failureCode === AI_ERRORS.stale ? 'retoucheChanged' : 'retoucheFailed'), type: 'error' });
    void queryClient.invalidateQueries({ queryKey: trpc.ai.documents.get.queryKey({ id: documentId }) });
    void queryClient.invalidateQueries({ queryKey: trpc.credits.balance.queryKey() });
  }, [documentId, editor, flush, queryClient, retouche, running, settle, t, trpc]);

  const start = useCallback((): void => {
    if (status.data && !status.data.consented) setConsentOpen(true);
    else void launch();
  }, [launch, status.data]);

  const accept = useCallback(async (): Promise<void> => {
    await consent.mutateAsync();
    await queryClient.invalidateQueries({ queryKey: trpc.ai.status.queryKey() });
    setConsentOpen(false);
    void launch();
  }, [consent, launch, queryClient, trpc]);

  return { start, running, consentOpen, setConsentOpen, accept, accepting: consent.isPending };
}

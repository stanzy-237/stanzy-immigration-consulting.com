'use client';

import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { DocumentBody } from '@/features/ai/lib/document-body';
import { useTRPC } from '@/trpc/client';

/** Saves this long after the last change. */
const SAVE_AFTER_MS = 800;

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error';
type Draft = { title: string; body: DocumentBody };

/**
 * The editor's autosave: each change waits SAVE_AFTER_MS, then one save at a
 * time goes out with the latest draft. `flush()` saves now and resolves once
 * the server holds what's on screen (a Retouche needs that first).
 */
export function useAutosave(id: string, onError: () => void): { status: SaveStatus; change: (draft: Draft) => void; flush: () => Promise<boolean> } {
  const trpc = useTRPC();
  const save = useMutation(trpc.ai.documents.save.mutationOptions());
  const [status, setStatus] = useState<SaveStatus>('saved');
  const latest = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });
  const { mutateAsync } = save;

  const run = useCallback(async (): Promise<boolean> => {
    if (running.current) await running.current;
    const draft = latest.current;
    if (!draft) return true;
    latest.current = null;
    setStatus('saving');
    const attempt = mutateAsync({ id, ...draft })
      .then(() => {
        if (!latest.current) setStatus('saved');
        return true;
      })
      .catch(() => {
        // Kept, so the next change or flush sends it again.
        latest.current ??= draft;
        setStatus('error');
        onErrorRef.current();
        return false;
      });
    running.current = attempt;
    const ok = await attempt;
    running.current = null;
    return ok;
  }, [id, mutateAsync]);

  const change = useCallback(
    (draft: Draft): void => {
      latest.current = draft;
      setStatus('dirty');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void run(), SAVE_AFTER_MS);
    },
    [run],
  );

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    if (running.current) await running.current;
    return latest.current ? run() : status !== 'error';
  }, [run, status]);

  // Leaving with changes not yet sent: the browser asks first.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent): void => {
      if (latest.current || running.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  return { status, change, flush };
}

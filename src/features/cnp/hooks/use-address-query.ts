'use client';

import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

function read(): string {
  return new URLSearchParams(window.location.search).get('q') ?? '';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

/**
 * The Recherche CNP's query, kept in the address (`?q=`) so a code's page
 * links back to its results. Empty on the server, so the pages stay static;
 * the browser reads it after the first paint.
 */
export function useAddressQuery(): [string, (query: string) => void] {
  const query = useSyncExternalStore(subscribe, read, () => '');
  const set = useCallback((next: string) => {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set('q', next);
    else url.searchParams.delete('q');
    window.history.replaceState(window.history.state, '', url);
    for (const listener of listeners) listener();
  }, []);
  return [query, set];
}

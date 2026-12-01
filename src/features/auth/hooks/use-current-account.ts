'use client';

import { useCallback } from 'react';

import { authClient } from '@/features/auth/lib/auth-client';

export type CurrentAccount = {
  name: string;
  email: string;
  /** The consultant sees the way into the Tableau de bord; the server still checks. */
  isConsultant: boolean;
};

/**
 * What a signed-in browser keeps that must not outlive the session: this
 * device stops receiving the Account's Notifications (its Alertes tirages stay
 * as they were), and the pages the service worker cached while signed in are
 * dropped. Best effort: sign-out goes ahead whatever happens here.
 */
async function forgetThisDevice(): Promise<void> {
  try {
    const subscription = await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription();
    if (subscription) {
      // tRPC's single-call form, with superjson's envelope, so this hook needs no tRPC provider.
      await fetch('/api/trpc/notifications.push.unsubscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ json: { endpoint: subscription.endpoint } }),
      });
    }
  } catch {
    // No worker, no push, or offline: nothing to detach.
  }
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('stanzy-shell-')).map((key) => caches.delete(key)));
  } catch {
    // No Cache Storage in this browser.
  }
}

/**
 * The signed-in Account as the browser sees it, plus sign-out. Reads the
 * session client-side so pages that show it (the nav on every static page)
 * stay statically rendered. Better Auth calls the person `user`; this hook
 * renames it to the glossary's Account so feature code never has to.
 */
export function useCurrentAccount(): {
  account: CurrentAccount | null;
  /** True until the browser knows whether someone is signed in. */
  pending: boolean;
  signOut: () => Promise<void>;
} {
  const { data, isPending } = authClient.useSession();
  const account = data
    ? { name: data.user.name, email: data.user.email, isConsultant: data.user.role === 'CONSULTANT' }
    : null;

  const signOut = useCallback(async (): Promise<void> => {
    // Before the session ends: detaching the device needs it.
    await forgetThisDevice();
    await authClient.signOut();
  }, []);

  return { account, pending: isPending, signOut };
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { AiConsentDialog } from '@/features/ai/components/ai-consent-dialog';
import { useTRPC } from '@/trpc/client';

/**
 * The AI notice, asked once per Account (`aiConsentAt`) before the first
 * document or AI action: `ensure(then)` runs `then` at once when it was given,
 * or after the Client accepts. Render `dialog` once in the screen.
 */
export function useAiConsent() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const status = useQuery(trpc.ai.status.queryOptions());
  const consent = useMutation(trpc.ai.consent.mutationOptions({ onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.ai.status.queryKey() }) }));
  const [open, setOpen] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const ensure = async (then: () => void) => {
    // Not loaded yet: asked, so a Client who agreed is never shown the notice again.
    const consented = status.data?.consented ?? (await queryClient.fetchQuery(trpc.ai.status.queryOptions()).catch(() => ({ consented: false }))).consented;
    if (consented) return then();
    pending.current = then;
    setOpen(true);
  };
  const dialog = (
    <AiConsentDialog
      open={open}
      onOpenChange={setOpen}
      accepting={consent.isPending}
      onAccept={() =>
        consent.mutate(undefined, {
          onSuccess: () => {
            setOpen(false);
            pending.current?.();
            pending.current = null;
          },
        })
      }
    />
  );
  return { ensure, dialog };
}

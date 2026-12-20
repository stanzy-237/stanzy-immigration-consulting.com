import { CreditsAdminView } from '@/features/credits/views/credits-admin-view';
import { HydrateClient, prefetch, trpc } from '@/trpc/server';

export default function Page() {
  prefetch(trpc.credits.admin.overview.queryOptions());
  return (
    <HydrateClient>
      <CreditsAdminView />
    </HydrateClient>
  );
}

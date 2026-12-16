import { Suspense } from 'react';

import { getPendingMoveRequests } from '@/lib/services/pace-groups/placement';
import { MemberPlacementPendingIsland } from './member-placement-pending-island';

function PanelSkeleton({ label }: { label: string }) {
  return (
    <div
      className="w-full min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6"
      aria-busy="true"
    >
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="h-5 w-40 max-w-[60%] animate-pulse rounded-md bg-muted" />
        <div className="h-6 w-10 shrink-0 animate-pulse rounded-full bg-muted" />
      </div>
      <div className="space-y-2">
        <div className="h-14 w-full animate-pulse rounded-lg bg-muted/60" />
        <div className="h-14 w-full animate-pulse rounded-lg bg-muted/60" />
      </div>
      <p className="break-words text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

async function PendingMovesLoader({ batchId }: { batchId: string }) {
  const requests = await getPendingMoveRequests(batchId);
  return (
    <MemberPlacementPendingIsland
      batchId={batchId}
      initialRequests={requests}
    />
  );
}

export function MemberPlacementSecondaryPanels({
  batchId,
}: {
  batchId: string;
}) {
  return (
    <div className="w-full min-w-0 max-w-full space-y-6">
      <Suspense
        fallback={<PanelSkeleton label="Loading pending move requests…" />}
      >
        <PendingMovesLoader batchId={batchId} />
      </Suspense>
    </div>
  );
}

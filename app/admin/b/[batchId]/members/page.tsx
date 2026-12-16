import { Suspense } from 'react';
import { notFound } from 'next/navigation';

import { requireBatchAccess, requireRole } from '@/lib/auth/authorize';
import { BatchMembersWorkspace } from '@/components/admin/pace-groups/batch-members-workspace';
import { PanelSkeleton } from '@/components/admin/pace-groups/panel-skeleton';
import { PlacementTab } from '@/components/admin/pace-groups/tabs/placement';
import { DelegationTab } from '@/components/admin/pace-groups/tabs/delegation';
import { MoveHistoryContent } from '@/components/admin/pace-groups/tabs/move-history-content';
import { getBatch, type MembersSearchParams } from '@/lib/data/batch-members';

export default async function BatchMembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ batchId: string }>;
  searchParams: Promise<MembersSearchParams>;
}) {
  const { batchId } = await params;
  const filters = await searchParams;
  await requireRole(['batch_admin', 'super_admin']);
  await requireBatchAccess(batchId);

  const batch = await getBatch(batchId);
  if (!batch) notFound();

  const placementKey = JSON.stringify([
    filters.q,
    filters.search,
    filters.status,
    filters.preference,
    filters.pref,
  ]);
  const delegationKey = `${filters.assignmentGroupId ?? ''}:${filters.assignmentPage ?? ''}`;

  return (
    <BatchMembersWorkspace
      batchId={batchId}
      batchName={batch.name}
      historyContent={
        <Suspense fallback={<PanelSkeleton rows={4} />}>
          <MoveHistoryContent batchId={batchId} />
        </Suspense>
      }
      placementContent={
        <Suspense key={placementKey} fallback={<PanelSkeleton />}>
          <PlacementTab batchId={batchId} searchParams={filters} />
        </Suspense>
      }
      delegationContent={
        <Suspense key={delegationKey} fallback={<PanelSkeleton />}>
          <DelegationTab batchId={batchId} searchParams={filters} />
        </Suspense>
      }
    />
  );
}

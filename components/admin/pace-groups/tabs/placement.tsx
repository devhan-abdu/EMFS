import { notFound } from 'next/navigation';
import { MemberPlacementPanel } from '@/components/admin/pace-groups/member-placement-panel';
import {
  getBatch,
  getBatchPaceGroupsWithAdmins,
  type MembersSearchParams,
} from '@/lib/data/batch-members';

export async function PlacementTab({
  batchId,
  searchParams,
}: {
  batchId: string;
  searchParams: MembersSearchParams;
}) {
  const [batch, groups] = await Promise.all([
    getBatch(batchId),
    getBatchPaceGroupsWithAdmins(batchId),
  ]);
  if (!batch) notFound();

  return (
    <MemberPlacementPanel
      batchId={batchId}
      batchName={batch.name}
      paceGroups={groups}
      totalMemberCount={batch.enrolled}
      searchParams={searchParams}
    />
  );
}

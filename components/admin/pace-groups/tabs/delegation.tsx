import { PaceMemberAssignmentPanel } from '@/components/admin/pace-groups/pace-member-assignment-panel';
import {
  getBatchPaceGroups,
  parsePositiveInt,
  type MembersSearchParams,
} from '@/lib/data/batch-members';
import { getPaceMemberAssignmentWorkspace } from '@/lib/services/pace-groups/pace-member-assignment';

export async function DelegationTab({
  batchId,
  searchParams,
}: {
  batchId: string;
  searchParams: MembersSearchParams;
}) {
  const allGroups = await getBatchPaceGroups(batchId);
  const activeGroups = allGroups.filter((group) => !group.archived);
  const selectedGroup =
    activeGroups.find((group) => group.id === searchParams.assignmentGroupId) ??
    activeGroups[0];

  const workspace = selectedGroup
    ? await getPaceMemberAssignmentWorkspace({
        batchId,
        paceGroupId: selectedGroup.id,
        page: parsePositiveInt(searchParams.assignmentPage),
      })
    : null;

  return (
    <PaceMemberAssignmentPanel
      key={selectedGroup?.id ?? 'none'}
      batchId={batchId}
      groups={activeGroups.map(({ id, name }) => ({ id, name }))}
      workspace={workspace}
      page={workspace?.page ?? 1}
    />
  );
}

import { notFound } from 'next/navigation';

import { PageHeader } from '@/components/shared/page-layout';
import { MemberPlacementPanel } from '@/components/admin/pace-groups/member-placement-panel';
import { requireBatchAccess } from '@/lib/auth/authorize';
import { requireRole } from '@/lib/auth/authorize';
import { getBatchDetail } from '@/lib/services/batches/batch-detail';
import { listPaceGroupsForBatch } from '@/lib/services/pace-groups/pace-group';
import { listPaceAdminAssignments } from '@/lib/services/pace-groups/pace-admin-assignment';
import { getPaceMemberAssignmentWorkspace } from '@/lib/services/pace-groups/pace-member-assignment';
import type { PaceGroupWithAdmins } from '@/components/admin/pace-groups/types';
import { PaceMemberAssignmentPanel } from '@/components/admin/pace-groups/pace-member-assignment-panel';

export default async function BatchMembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ batchId: string }>;
  searchParams: Promise<{
    q?: string;
    search?: string;
    status?: string;
    preference?: string;
    pref?: string;
    assignmentGroupId?: string;
    assignmentPage?: string;
  }>;
}) {
  const { batchId } = await params;
  const filters = await searchParams;
  await requireRole(['batch_admin', 'super_admin']);
  await requireBatchAccess(batchId);

  const [batch, rawGroups] = await Promise.all([
    getBatchDetail(batchId),
    listPaceGroupsForBatch({ batchId, includeArchived: true }),
  ]);

  if (!batch) notFound();

  const groups: PaceGroupWithAdmins[] = await Promise.all(
    rawGroups.map(async (group) => ({
      ...group,
      admins: await listPaceAdminAssignments({ paceGroupId: group.id }),
    })),
  );
  const activeGroups = groups.filter((group) => !group.archived);
  const selectedGroup =
    activeGroups.find((group) => group.id === filters.assignmentGroupId) ??
    activeGroups[0];
  const requestedPage = Number(filters.assignmentPage ?? 1);
  const assignmentPage =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  let assignmentWorkspace = selectedGroup
    ? await getPaceMemberAssignmentWorkspace({
        batchId,
        paceGroupId: selectedGroup.id,
        page: assignmentPage,
      })
    : null;

  if (
    selectedGroup &&
    assignmentWorkspace &&
    assignmentWorkspace.totalPages > 0 &&
    assignmentPage > assignmentWorkspace.totalPages
  ) {
    assignmentWorkspace = await getPaceMemberAssignmentWorkspace({
      batchId,
      paceGroupId: selectedGroup.id,
      page: assignmentWorkspace.totalPages,
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Members & placements"
        description={`${batch.name} · member roster and placement decisions`}
      />
      <MemberPlacementPanel
        batchId={batchId}
        batchName={batch.name}
        paceGroups={groups}
        totalMemberCount={batch.enrolled}
        searchParams={filters}
      />
      <PaceMemberAssignmentPanel
        batchId={batchId}
        groups={activeGroups.map(({ id, name }) => ({ id, name }))}
        workspace={assignmentWorkspace}
        page={assignmentWorkspace?.page ?? 1}
      />
    </div>
  );
}

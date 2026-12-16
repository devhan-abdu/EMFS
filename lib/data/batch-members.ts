import { cache } from 'react';
import { getBatchDetail } from '@/lib/services/batches/batch-detail';
import { listPaceGroupsForBatch } from '@/lib/services/pace-groups/pace-group';
import { listPaceAdminAssignmentsForGroups } from '@/lib/services/pace-groups/pace-admin-assignment';
import type { PaceGroupWithAdmins } from '@/components/admin/pace-groups/types';

export type MembersSearchParams = {
  q?: string;
  search?: string;
  status?: string;
  preference?: string;
  pref?: string;
  assignmentGroupId?: string;
  assignmentPage?: string;
};

export const getBatch = cache((batchId: string) => getBatchDetail(batchId));

export const getBatchPaceGroups = cache((batchId: string) =>
  listPaceGroupsForBatch({ batchId, includeArchived: true }),
);

export const getBatchPaceGroupsWithAdmins = cache(
  async (batchId: string): Promise<PaceGroupWithAdmins[]> => {
    const groups = await getBatchPaceGroups(batchId);
    const adminsByGroup = await listPaceAdminAssignmentsForGroups(
      groups.map((group) => group.id),
    );
    return groups.map((group) => ({
      ...group,
      admins: adminsByGroup[group.id] ?? [],
    }));
  },
);

export function parsePositiveInt(value: string | undefined, fallback = 1) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

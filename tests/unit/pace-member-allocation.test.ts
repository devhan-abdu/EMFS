import { describe, expect, it } from 'vitest';
import { allocatePaceMembersFairly } from '@/lib/services/pace-groups/pace-member-allocation';

describe('allocatePaceMembersFairly', () => {
  it('distributes members to keep equal-capacity workloads within one', () => {
    const allocations = allocatePaceMembersFairly(
      ['member-4', 'member-1', 'member-3', 'member-2', 'member-5'],
      [
        { profileId: 'admin-b', memberCount: 0 },
        { profileId: 'admin-a', memberCount: 0 },
      ],
    );

    expect(allocations).toEqual([
      { profileId: 'member-1', paceAdminProfileId: 'admin-a' },
      { profileId: 'member-2', paceAdminProfileId: 'admin-b' },
      { profileId: 'member-3', paceAdminProfileId: 'admin-a' },
      { profileId: 'member-4', paceAdminProfileId: 'admin-b' },
      { profileId: 'member-5', paceAdminProfileId: 'admin-a' },
    ]);
  });

  it('uses existing loads and stable profile IDs to break ties', () => {
    const allocations = allocatePaceMembersFairly(
      ['member-2', 'member-1'],
      [
        { profileId: 'admin-b', memberCount: 4 },
        { profileId: 'admin-a', memberCount: 1 },
      ],
    );

    expect(allocations).toEqual([
      { profileId: 'member-1', paceAdminProfileId: 'admin-a' },
      { profileId: 'member-2', paceAdminProfileId: 'admin-a' },
    ]);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  AuthzErrorClass,
  mockRequireRole,
  mockRequireBatchAccess,
  serviceMocks,
} = vi.hoisted(() => {
  class AuthzError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'AuthzError';
    }
  }

  return {
    AuthzErrorClass: AuthzError,
    mockRequireRole: vi.fn(),
    mockRequireBatchAccess: vi.fn(),
    serviceMocks: {
      assignPaceMemberToAdmin: vi.fn(),
      autoAssignUnassignedPaceMembers: vi.fn(),
      bulkAssignPaceMembersToAdmin: vi.fn(),
      confirmPaceMemberRebalance: vi.fn(),
      previewPaceMemberRebalance: vi.fn(),
    },
  };
});

vi.mock('@/lib/auth/authorize', () => ({
  AuthzError: AuthzErrorClass,
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  requireBatchAccess: (...args: unknown[]) => mockRequireBatchAccess(...args),
}));

vi.mock('@/lib/services/pace-groups/pace-member-assignment', () => ({
  ...serviceMocks,
  PaceMemberAssignmentError: class PaceMemberAssignmentError extends Error {},
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import {
  assignPaceMemberAction,
  autoAssignPaceMembersAction,
} from '@/actions/pace-member-assignment';

const BATCH_ID = 'a0000000-0000-4000-8000-000000000001';
const GROUP_ID = 'a0000000-0000-4000-8000-000000000002';
const MEMBER_ID = 'a0000000-0000-4000-8000-000000000003';
const ADMIN_ID = 'a0000000-0000-4000-8000-000000000004';
const ACTOR_ID = 'a0000000-0000-4000-8000-000000000005';

describe('Pace Member Assignment Actions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('requires an admin role before parsing malformed form input', async () => {
    mockRequireRole.mockRejectedValueOnce(
      new AuthzErrorClass('Batch-admin access is required.'),
    );

    await expect(assignPaceMemberAction(null, new FormData())).rejects.toThrow(
      'Batch-admin access is required.',
    );

    expect(mockRequireRole).toHaveBeenCalledWith([
      'batch_admin',
      'super_admin',
    ]);
    expect(mockRequireBatchAccess).not.toHaveBeenCalled();
  });

  it('returns structured field errors for invalid assignment input', async () => {
    mockRequireRole.mockResolvedValueOnce({ profile: { id: ACTOR_ID } });

    const result = await assignPaceMemberAction(null, new FormData());

    expect(result).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          field: 'batchId',
          code: 'invalid_type',
        }),
      ]),
    });
  });

  it('checks batch access and assigns the session actor for valid input', async () => {
    mockRequireRole.mockResolvedValueOnce({ profile: { id: ACTOR_ID } });
    mockRequireBatchAccess.mockResolvedValueOnce({});
    serviceMocks.assignPaceMemberToAdmin.mockResolvedValueOnce({});

    const formData = new FormData();
    formData.set('batchId', BATCH_ID);
    formData.set('paceGroupId', GROUP_ID);
    formData.set('profileId', MEMBER_ID);
    formData.set('paceAdminProfileId', ADMIN_ID);

    const result = await assignPaceMemberAction(null, formData);

    expect(result).toEqual({ ok: true, message: 'Member assignment saved.' });
    expect(mockRequireBatchAccess).toHaveBeenCalledWith(BATCH_ID);
    expect(serviceMocks.assignPaceMemberToAdmin).toHaveBeenCalledWith(
      {
        batchId: BATCH_ID,
        paceGroupId: GROUP_ID,
        profileId: MEMBER_ID,
        paceAdminProfileId: ADMIN_ID,
      },
      ACTOR_ID,
    );
  });

  it('returns an actionable success count for automatic distribution', async () => {
    mockRequireRole.mockResolvedValueOnce({ profile: { id: ACTOR_ID } });
    mockRequireBatchAccess.mockResolvedValueOnce({});
    serviceMocks.autoAssignUnassignedPaceMembers.mockResolvedValueOnce({
      assignedCount: 2,
      assignments: [],
    });

    const formData = new FormData();
    formData.set('batchId', BATCH_ID);
    formData.set('paceGroupId', GROUP_ID);

    const result = await autoAssignPaceMembersAction(null, formData);

    expect(result).toEqual({
      ok: true,
      message: '2 unassigned member(s) distributed.',
    });
  });
});

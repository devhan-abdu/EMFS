import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  requirePaceGroupAccess: vi.fn(),
  resolveMemberScope: vi.fn(),
  getMembersForViewer: vi.fn(),
  getPaceDayContext: vi.fn(),
  isWeekInGroup: vi.fn(),
  closeAttendanceWeek: vi.fn(),
  grantLatePermission: vi.fn(),
  revokeLatePermission: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock('@/lib/auth/authorize', () => ({
  ADMIN_ROLES: ['batch_admin', 'pace_admin', 'super_admin'],
  AuthzError: class AuthzError extends Error {},
  requireRole: mocks.requireRole,
  requirePaceGroupAccess: mocks.requirePaceGroupAccess,
}));
vi.mock('@/lib/services/curriculum/members', () => ({
  resolveMemberScope: mocks.resolveMemberScope,
  getMembersForViewer: mocks.getMembersForViewer,
}));
vi.mock('@/lib/services/curriculum/pace-day', () => ({
  getPaceDayContext: mocks.getPaceDayContext,
}));
vi.mock('@/lib/services/curriculum/attendance', () => ({
  publishAttendanceWeek: vi.fn(),
  resolveStuckWeek: vi.fn(),
  isWeekInGroup: mocks.isWeekInGroup,
  closeAttendanceWeek: mocks.closeAttendanceWeek,
  grantLatePermission: mocks.grantLatePermission,
  revokeLatePermission: mocks.revokeLatePermission,
}));
vi.mock('@/lib/services/telegram/attendance-reminder', () => ({
  sendAttendanceReminder: vi.fn(),
}));

import {
  closeAttendanceWeekAction,
  grantLatePermissionAction,
  revokeLatePermissionAction,
} from '@/actions/attendance-reminder';
import {
  closeAttendanceWeekSchema,
  latePermissionSchema,
} from '@/lib/validations/curriculum';

const GROUP_ID = '00000000-0000-4000-8000-000000000001';
const WEEK_ID = '00000000-0000-4000-8000-000000000002';
const ASSIGNED_MEMBER_ID = '00000000-0000-4000-8000-000000000003';
const UNASSIGNED_MEMBER_ID = '00000000-0000-4000-8000-000000000004';
const PACE_ADMIN_ID = '00000000-0000-4000-8000-000000000010';
const BATCH_ADMIN_ID = '00000000-0000-4000-8000-000000000011';

function buildFormData(entries: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    formData.set(key, value);
  }
  return formData;
}

describe('attendance week & late permission actions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getPaceDayContext.mockResolvedValue({
      group: { id: GROUP_ID },
      book: { id: 'book-1' },
      today: '2026-12-30',
    });
    mocks.isWeekInGroup.mockResolvedValue(true);
    mocks.closeAttendanceWeek.mockResolvedValue({ ok: true });
    mocks.grantLatePermission.mockResolvedValue({ ok: true });
    mocks.revokeLatePermission.mockResolvedValue({ ok: true });
  });

  describe('schemas', () => {
    it('validates closeAttendanceWeekSchema and latePermissionSchema', () => {
      expect(
        closeAttendanceWeekSchema.safeParse({
          paceGroupId: GROUP_ID,
          weekId: WEEK_ID,
        }).success,
      ).toBe(true);
      expect(
        closeAttendanceWeekSchema.safeParse({
          paceGroupId: 'not-a-uuid',
          weekId: WEEK_ID,
        }).success,
      ).toBe(false);

      expect(
        latePermissionSchema.safeParse({
          paceGroupId: GROUP_ID,
          weekId: WEEK_ID,
          profileId: ASSIGNED_MEMBER_ID,
        }).success,
      ).toBe(true);
      expect(
        latePermissionSchema.safeParse({
          paceGroupId: GROUP_ID,
          weekId: WEEK_ID,
          profileId: 'bad',
        }).success,
      ).toBe(false);
    });
  });

  describe('closeAttendanceWeekAction', () => {
    it('calls requireRole before parsing input', async () => {
      mocks.requireRole.mockRejectedValue(new Error('Unauthorized'));

      await expect(
        closeAttendanceWeekAction(null, buildFormData({ paceGroupId: 'bad' })),
      ).rejects.toThrow('Unauthorized');

      expect(mocks.requireRole).toHaveBeenCalledWith([
        'batch_admin',
        'pace_admin',
        'super_admin',
      ]);
      expect(mocks.closeAttendanceWeek).not.toHaveBeenCalled();
    });

    it('closes an open week and revalidates attendance paths', async () => {
      mocks.requireRole.mockResolvedValue({ profile: { id: PACE_ADMIN_ID } });
      mocks.resolveMemberScope.mockResolvedValue({
        kind: 'assigned',
        adminProfileId: PACE_ADMIN_ID,
      });

      const result = await closeAttendanceWeekAction(
        null,
        buildFormData({ paceGroupId: GROUP_ID, weekId: WEEK_ID }),
      );

      expect(result).toMatchObject({ ok: true });
      expect(mocks.requirePaceGroupAccess).toHaveBeenCalledWith(GROUP_ID);
      expect(mocks.closeAttendanceWeek).toHaveBeenCalledWith(
        expect.objectContaining({ group: { id: GROUP_ID } }),
        WEEK_ID,
      );
      expect(mocks.revalidatePath).toHaveBeenCalledWith(`/admin/g/${GROUP_ID}`);
      expect(mocks.revalidatePath).toHaveBeenCalledWith(
        `/admin/g/${GROUP_ID}/attendance`,
      );
    });
  });

  describe('grantLatePermissionAction', () => {
    it('calls requireRole before parsing input', async () => {
      mocks.requireRole.mockRejectedValue(new Error('Unauthorized'));

      await expect(
        grantLatePermissionAction(null, buildFormData({ paceGroupId: 'bad' })),
      ).rejects.toThrow('Unauthorized');

      expect(mocks.grantLatePermission).not.toHaveBeenCalled();
    });

    it('blocks pace_admin from granting late permission to an unassigned member', async () => {
      mocks.requireRole.mockResolvedValue({ profile: { id: PACE_ADMIN_ID } });
      mocks.resolveMemberScope.mockResolvedValue({
        kind: 'assigned',
        adminProfileId: PACE_ADMIN_ID,
      });
      mocks.getMembersForViewer.mockResolvedValue({
        mine: [{ id: ASSIGNED_MEMBER_ID, name: 'Assigned Member' }],
        allCount: 2,
      });

      const result = await grantLatePermissionAction(
        null,
        buildFormData({
          paceGroupId: GROUP_ID,
          weekId: WEEK_ID,
          profileId: UNASSIGNED_MEMBER_ID,
        }),
      );

      expect(result).toEqual({
        ok: false,
        error: 'Member not found in your scope.',
      });
      expect(mocks.grantLatePermission).not.toHaveBeenCalled();
    });

    it('blocks granting late permission when week is not in pace group', async () => {
      mocks.requireRole.mockResolvedValue({ profile: { id: PACE_ADMIN_ID } });
      mocks.resolveMemberScope.mockResolvedValue({
        kind: 'assigned',
        adminProfileId: PACE_ADMIN_ID,
      });
      mocks.isWeekInGroup.mockResolvedValue(false);

      const result = await grantLatePermissionAction(
        null,
        buildFormData({
          paceGroupId: GROUP_ID,
          weekId: WEEK_ID,
          profileId: ASSIGNED_MEMBER_ID,
        }),
      );

      expect(result).toEqual({
        ok: false,
        error: 'Attendance week not found in this pace group.',
      });
      expect(mocks.grantLatePermission).not.toHaveBeenCalled();
    });

    it('allows pace_admin to grant late permission for an assigned member', async () => {
      mocks.requireRole.mockResolvedValue({ profile: { id: PACE_ADMIN_ID } });
      mocks.resolveMemberScope.mockResolvedValue({
        kind: 'assigned',
        adminProfileId: PACE_ADMIN_ID,
      });
      mocks.getMembersForViewer.mockResolvedValue({
        mine: [{ id: ASSIGNED_MEMBER_ID, name: 'Assigned Member' }],
        allCount: 2,
      });

      const result = await grantLatePermissionAction(
        null,
        buildFormData({
          paceGroupId: GROUP_ID,
          weekId: WEEK_ID,
          profileId: ASSIGNED_MEMBER_ID,
        }),
      );

      expect(result).toMatchObject({ ok: true });
      expect(mocks.grantLatePermission).toHaveBeenCalledWith({
        weekId: WEEK_ID,
        profileIds: [ASSIGNED_MEMBER_ID],
        grantedBy: PACE_ADMIN_ID,
      });
      expect(mocks.revalidatePath).toHaveBeenCalledWith(`/admin/g/${GROUP_ID}`);
      expect(mocks.revalidatePath).toHaveBeenCalledWith(
        `/admin/g/${GROUP_ID}/attendance`,
      );
      expect(mocks.revalidatePath).toHaveBeenCalledWith(
        `/admin/g/${GROUP_ID}/members`,
      );
      expect(mocks.revalidatePath).toHaveBeenCalledWith(
        `/admin/g/${GROUP_ID}/members/${ASSIGNED_MEMBER_ID}`,
      );
    });

    it('allows batch_admin to grant late permission for any active group member', async () => {
      mocks.requireRole.mockResolvedValue({ profile: { id: BATCH_ADMIN_ID } });
      mocks.resolveMemberScope.mockResolvedValue({ kind: 'all' });
      mocks.getMembersForViewer.mockResolvedValue({
        mine: [
          { id: ASSIGNED_MEMBER_ID, name: 'Assigned Member' },
          { id: UNASSIGNED_MEMBER_ID, name: 'Other Member' },
        ],
        allCount: 2,
      });

      const result = await grantLatePermissionAction(
        null,
        buildFormData({
          paceGroupId: GROUP_ID,
          weekId: WEEK_ID,
          profileId: UNASSIGNED_MEMBER_ID,
        }),
      );

      expect(result).toMatchObject({ ok: true });
      expect(mocks.grantLatePermission).toHaveBeenCalledWith({
        weekId: WEEK_ID,
        profileIds: [UNASSIGNED_MEMBER_ID],
        grantedBy: BATCH_ADMIN_ID,
      });
    });
  });

  describe('revokeLatePermissionAction', () => {
    it('blocks pace_admin from revoking late permission for an unassigned member', async () => {
      mocks.requireRole.mockResolvedValue({ profile: { id: PACE_ADMIN_ID } });
      mocks.resolveMemberScope.mockResolvedValue({
        kind: 'assigned',
        adminProfileId: PACE_ADMIN_ID,
      });
      mocks.getMembersForViewer.mockResolvedValue({
        mine: [{ id: ASSIGNED_MEMBER_ID, name: 'Assigned Member' }],
        allCount: 2,
      });

      const result = await revokeLatePermissionAction(
        null,
        buildFormData({
          paceGroupId: GROUP_ID,
          weekId: WEEK_ID,
          profileId: UNASSIGNED_MEMBER_ID,
        }),
      );

      expect(result).toEqual({
        ok: false,
        error: 'Member not found in your scope.',
      });
      expect(mocks.revokeLatePermission).not.toHaveBeenCalled();
    });

    it('allows batch_admin to revoke late permission for any active group member', async () => {
      mocks.requireRole.mockResolvedValue({ profile: { id: BATCH_ADMIN_ID } });
      mocks.resolveMemberScope.mockResolvedValue({ kind: 'all' });
      const members = {
        mine: [
          { id: ASSIGNED_MEMBER_ID, name: 'Assigned Member' },
          { id: UNASSIGNED_MEMBER_ID, name: 'Other Member' },
        ],
        allCount: 2,
      };
      mocks.getMembersForViewer.mockResolvedValue(members);

      const result = await revokeLatePermissionAction(
        null,
        buildFormData({
          paceGroupId: GROUP_ID,
          weekId: WEEK_ID,
          profileId: UNASSIGNED_MEMBER_ID,
        }),
      );

      expect(result).toMatchObject({ ok: true });
      expect(mocks.revokeLatePermission).toHaveBeenCalledWith(
        expect.objectContaining({ group: { id: GROUP_ID } }),
        members,
        { weekId: WEEK_ID, profileId: UNASSIGNED_MEMBER_ID },
      );
      expect(mocks.revalidatePath).toHaveBeenCalledWith(
        `/admin/g/${GROUP_ID}/members/${UNASSIGNED_MEMBER_ID}`,
      );
    });
  });
});

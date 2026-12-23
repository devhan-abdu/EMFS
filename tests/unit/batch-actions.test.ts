import { describe, it, expect, vi, beforeEach } from 'vitest';
import { redirect } from 'next/navigation';
import { createBatchAction } from '@/actions/batch';
import * as authorizeModule from '@/lib/auth/authorize';
import * as batchService from '@/lib/services/batches/batch';
import { updateScheduleSettingsSchema } from '@/lib/validations/batch-settings';

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/authorize', () => ({
  requireRole: vi.fn(),
  AuthzError: class AuthzError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
      this.name = 'AuthzError';
    }
  },
}));

vi.mock('@/lib/services/batches/batch', () => ({
  createBatch: vi.fn(),
  BatchError: class BatchError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
      this.name = 'BatchError';
    }
  },
}));

describe('Batch Server Actions - Authorization & Execution', () => {
  const superAdminProfileId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockSuperAdminUser = {
    authUserId: 'auth-super-1',
    email: 'super@example.com',
    profile: {
      id: superAdminProfileId,
      authUserId: 'auth-super-1',
      role: 'super_admin' as const,
      isSuperAdmin: true,
      firstName: 'Super',
      fatherName: 'Admin',
      grandfatherName: null,
      telegramUsername: null,
      phone: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  };

  it('accepts valid readingDays, non-overlapping attendanceDay, and attendanceTime', () => {
    const parsed = updateScheduleSettingsSchema.parse({
      batchId: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      readingDays: [1, 3, 5],
      attendanceDay: 6,
      attendanceTime: '19:00',
    });

    expect(parsed.readingDays).toEqual([1, 3, 5]);
    expect(parsed.attendanceDay).toBe(6);
    expect(parsed.attendanceTime).toBe('19:00');
  });

  it('permits Super Admin to create a batch from FormData and returns the created batch', async () => {
    vi.mocked(authorizeModule.requireRole).mockResolvedValue(
      mockSuperAdminUser,
    );

    const mockBatchRecord = {
      id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      name: 'New Batch 2026',
      maxMembers: 50,
      paceGroupCount: 1,
      registrationOpen: false,
      autoApprove: true,
      startDate: '2099-01-15',
      readingDays: [1, 2, 3, 4, 5],
      attendanceDay: 6,
      attendanceTime: '20:00',
      createdBy: superAdminProfileId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.mocked(batchService.createBatch).mockResolvedValue({
      batch: mockBatchRecord,
      assignedAdminIds: [superAdminProfileId],
    });

    const formData = new FormData();
    formData.append('name', 'New Batch 2026');
    formData.append('maxMembers', '50');
    formData.append('paceGroupCount', '1');
    formData.append('startDate', '2099-01-15');
    formData.append('readingDays', '1');
    formData.append('readingDays', '2');
    formData.append('readingDays', '3');
    formData.append('readingDays', '4');
    formData.append('readingDays', '5');
    formData.append('attendanceDay', '6');
    formData.append('attendanceTime', '20:00');
    formData.append('telegramTopicSyncMode', 'managed');

    const result = await createBatchAction(null, formData);

    expect(authorizeModule.requireRole).toHaveBeenCalledWith(['super_admin']);
    expect(batchService.createBatch).toHaveBeenCalledWith(
      superAdminProfileId,
      expect.objectContaining({
        name: 'New Batch 2026',
        maxMembers: 50,
        paceGroupCount: 1,
        readingDays: [1, 2, 3, 4, 5],
        attendanceDay: 6,
        attendanceTime: '20:00',
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      data: {
        batch: { id: mockBatchRecord.id, name: mockBatchRecord.name },
        assignedAdminIds: [superAdminProfileId],
      },
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it('does not set or pass registrationOpen even if supplied in FormData', async () => {
    vi.mocked(authorizeModule.requireRole).mockResolvedValue(
      mockSuperAdminUser,
    );

    const mockBatchRecord = {
      id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      name: 'No Registration Toggle Batch',
      maxMembers: 50,
      paceGroupCount: 1,
      registrationOpen: false,
      autoApprove: true,
      startDate: '2099-01-15',
      readingDays: [1, 2, 3, 4, 5],
      attendanceDay: 6,
      attendanceTime: '20:00',
      createdBy: superAdminProfileId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.mocked(batchService.createBatch).mockResolvedValue({
      batch: mockBatchRecord,
      assignedAdminIds: [superAdminProfileId],
    });

    const formData = new FormData();
    formData.append('name', 'No Registration Toggle Batch');
    formData.append('maxMembers', '50');
    formData.append('paceGroupCount', '1');
    formData.append('startDate', '2099-01-15');
    formData.append('readingDays', '1');
    formData.append('readingDays', '2');
    formData.append('readingDays', '3');
    formData.append('readingDays', '4');
    formData.append('readingDays', '5');
    formData.append('attendanceDay', '6');
    formData.append('attendanceTime', '20:00');
    formData.append('telegramTopicSyncMode', 'managed');
    formData.append('registrationOpen', 'true');

    const result = await createBatchAction(null, formData);

    expect(result?.ok).toBe(true);
    const passedInput = vi.mocked(batchService.createBatch).mock.calls[0][1];
    expect(passedInput).not.toHaveProperty('registrationOpen');
  });

  it('accepts plain object payload and returns the created batch', async () => {
    vi.mocked(authorizeModule.requireRole).mockResolvedValue(
      mockSuperAdminUser,
    );

    const mockBatchRecord = {
      id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      name: 'Object Batch 2026',
      maxMembers: 80,
      paceGroupCount: 2,
      registrationOpen: false,
      autoApprove: true,
      startDate: '2099-01-15',
      readingDays: [1, 2, 3, 4, 5],
      attendanceDay: 6,
      attendanceTime: '20:00',
      createdBy: superAdminProfileId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.mocked(batchService.createBatch).mockResolvedValue({
      batch: mockBatchRecord,
      assignedAdminIds: [superAdminProfileId],
    });

    const formData = new FormData();
    formData.append('name', 'Object Batch 2026');
    formData.append('maxMembers', '80');
    formData.append('paceGroupCount', '2');
    formData.append('startDate', '2099-01-15');
    formData.append('readingDays', '1');
    formData.append('readingDays', '2');
    formData.append('readingDays', '3');
    formData.append('readingDays', '4');
    formData.append('readingDays', '5');
    formData.append('attendanceDay', '6');
    formData.append('attendanceTime', '20:00');
    formData.append('telegramTopicSyncMode', 'managed');

    const result = await createBatchAction(null, formData);

    expect(batchService.createBatch).toHaveBeenCalledWith(
      superAdminProfileId,
      expect.objectContaining({
        name: 'Object Batch 2026',
        maxMembers: 80,
        paceGroupCount: 2,
        readingDays: [1, 2, 3, 4, 5],
        attendanceDay: 6,
        attendanceTime: '20:00',
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      data: {
        batch: { id: mockBatchRecord.id, name: mockBatchRecord.name },
        assignedAdminIds: [superAdminProfileId],
      },
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it('creates a batch configured to connect an existing Telegram group', async () => {
    vi.mocked(authorizeModule.requireRole).mockResolvedValue(
      mockSuperAdminUser,
    );

    vi.mocked(batchService.createBatch).mockResolvedValue({
      batch: {
        id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
        name: 'Existing Group Batch',
        maxMembers: 50,
        paceGroupCount: 1,
        registrationOpen: false,
        autoApprove: true,
        startDate: '2099-01-15',
        readingDays: [1, 2, 3, 4, 5],
        attendanceDay: 6,
        attendanceTime: '20:00',
        telegramTopicSyncMode: 'manual',
        createdBy: superAdminProfileId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      assignedAdminIds: [superAdminProfileId],
    });

    const formData = new FormData();
    formData.append('name', 'Existing Group Batch');
    formData.append('maxMembers', '50');
    formData.append('paceGroupCount', '1');
    formData.append('startDate', '2099-01-15');
    formData.append('readingDays', '1');
    formData.append('readingDays', '2');
    formData.append('readingDays', '3');
    formData.append('readingDays', '4');
    formData.append('readingDays', '5');
    formData.append('attendanceDay', '6');
    formData.append('attendanceTime', '20:00');
    formData.append('telegramTopicSyncMode', 'manual');

    const result = await createBatchAction(null, formData);

    expect(batchService.createBatch).toHaveBeenCalledWith(
      superAdminProfileId,
      expect.objectContaining({ telegramTopicSyncMode: 'manual' }),
    );
    expect(result?.ok).toBe(true);
  });

  it('rejects unauthorized access when user is not a super_admin', async () => {
    vi.mocked(authorizeModule.requireRole).mockRejectedValue(
      new authorizeModule.AuthzError(
        'FORBIDDEN',
        "Role 'batch_admin' is not permitted. Required at least: super_admin.",
      ),
    );

    const formData = new FormData();
    formData.append('name', 'Forbidden Batch');
    formData.append('maxMembers', '50');
    formData.append('paceGroupCount', '1');
    formData.append('startDate', '2099-01-15');
    formData.append('readingDays', '1');
    formData.append('readingDays', '2');
    formData.append('readingDays', '3');
    formData.append('readingDays', '4');
    formData.append('readingDays', '5');
    formData.append('attendanceDay', '6');
    formData.append('attendanceTime', '20:00');
    formData.append('telegramTopicSyncMode', 'managed');

    await expect(createBatchAction(null, formData)).rejects.toThrow(
      "Role 'batch_admin' is not permitted",
    );

    expect(batchService.createBatch).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it('returns validation error object on invalid input without redirecting', async () => {
    vi.mocked(authorizeModule.requireRole).mockResolvedValue(
      mockSuperAdminUser,
    );

    const formData = new FormData();
    formData.append('name', ''); // Empty name
    formData.append('maxMembers', '-5'); // Negative max members
    formData.append('paceGroupCount', '-1'); // Negative values are invalid
    formData.append('startDate', 'invalid');
    formData.append('attendanceDay', '1'); // conflicts with readingDays or empty readingDays
    formData.append('telegramTopicSyncMode', 'managed');

    const res = await createBatchAction(null, formData);
    expect(res?.ok).toBe(false);
    if (res && !res.ok && res.errors) {
      expect(res.errors.fieldErrors).toHaveProperty('name');
      expect(res.errors.fieldErrors).toHaveProperty('maxMembers');
      expect(res.errors.fieldErrors).toHaveProperty('paceGroupCount');
      expect(res.errors.fieldErrors).toHaveProperty('startDate');
      expect(res.errors.fieldErrors).toHaveProperty('readingDays');
    }
    expect(batchService.createBatch).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it('handles BatchError gracefully and returns formatted form error', async () => {
    vi.mocked(authorizeModule.requireRole).mockResolvedValue(
      mockSuperAdminUser,
    );

    vi.mocked(batchService.createBatch).mockRejectedValue(
      new batchService.BatchError(
        'ADMIN_NOT_FOUND',
        'Admin profile(s) not found: 11111111-1111-4111-8111-111111111111',
      ),
    );

    const formData = new FormData();
    formData.append('name', 'Valid Name');
    formData.append('maxMembers', '50');
    formData.append('paceGroupCount', '1');
    formData.append('startDate', '2099-01-15');
    formData.append('readingDays', '1');
    formData.append('readingDays', '2');
    formData.append('readingDays', '3');
    formData.append('readingDays', '4');
    formData.append('readingDays', '5');
    formData.append('attendanceDay', '6');
    formData.append('attendanceTime', '20:00');
    formData.append('telegramTopicSyncMode', 'managed');
    formData.append('adminIds', '11111111-1111-4111-8111-111111111111');

    const res = await createBatchAction(null, formData);
    expect(res?.ok).toBe(false);
    if (res && !res.ok && res.errors) {
      expect(res.errors.formErrors).toContain(
        'Admin profile(s) not found: 11111111-1111-4111-8111-111111111111',
      );
    }
    expect(redirect).not.toHaveBeenCalled();
  });
});

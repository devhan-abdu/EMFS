import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('server-only', () => ({}));

const mockSelect = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockTransaction = vi.fn();

vi.mock('@/db', () => ({
  db: {
    select: (...args: unknown[]) => mockSelect(...args),
    insert: (...args: unknown[]) => mockInsert(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
    transaction: (...args: unknown[]) => mockTransaction(...args),
    query: {
      batches: { findFirst: vi.fn() },
      paceGroups: { findMany: vi.fn(), findFirst: vi.fn() },
      batchBreaks: { findMany: vi.fn(), findFirst: vi.fn() },
    },
  },
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

const { AuthzErrorClass, mockRequireBatchAccess, mockRequirePaceGroupAccess } =
  vi.hoisted(() => {
    class AuthzError extends Error {
      code: string;
      constructor(code: 'UNAUTHENTICATED' | 'FORBIDDEN', message: string) {
        super(message);
        this.name = 'AuthzError';
        this.code = code;
      }
    }

    return {
      AuthzErrorClass: AuthzError,
      mockRequireBatchAccess: vi.fn(),
      mockRequirePaceGroupAccess: vi.fn(),
    };
  });

vi.mock('@/lib/auth/authorize', () => ({
  AuthzError: AuthzErrorClass,
  requireBatchAccess: (...args: unknown[]) => mockRequireBatchAccess(...args),
  requirePaceGroupAccess: (...args: unknown[]) =>
    mockRequirePaceGroupAccess(...args),
}));

import {
  saveScheduleSettingsAction,
  createBatchBreakAction,
  deleteBatchBreakAction,
} from '@/actions/batch-settings';
import {
  createBatchBreakSchema,
  updateScheduleSettingsSchema,
} from '@/lib/validations/batch-settings';

const BATCH_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_BATCH_ID = '22222222-2222-4222-8222-222222222222';
const GROUP_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const GROUP_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const BREAK_BATCH_ID = '99999999-9999-4999-8999-999999999999';
const BREAK_GROUP_ID = '88888888-8888-4888-8888-888888888888';

const BATCH_ADMIN_USER = {
  authUserId: 'admin-1',
  email: 'admin@example.com',
  profile: { id: 'prof-admin', isSuperAdmin: false },
};

const PACE_ADMIN_A_USER = {
  authUserId: 'pace-a',
  email: 'pacea@example.com',
  profile: { id: 'prof-pace-a', isSuperAdmin: false },
};

describe('EMF-88 Schedule Persistence, Propagation, Breaks & Authorization', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe('1. Schedule Validation', () => {
    it('accepts valid readingDays (0-6), non-overlapping attendanceDay, and HH:MM time', () => {
      const parsed = updateScheduleSettingsSchema.safeParse({
        batchId: BATCH_ID,
        readingDays: [5, 1, 3, 1],
        attendanceDay: 6,
        attendanceTime: '19:30',
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.readingDays).toEqual([1, 3, 5]);
        expect(parsed.data.attendanceDay).toBe(6);
        expect(parsed.data.attendanceTime).toBe('19:30');
      }
    });

    it('rejects empty readingDays', () => {
      const parsed = updateScheduleSettingsSchema.safeParse({
        batchId: BATCH_ID,
        readingDays: [],
        attendanceDay: 6,
        attendanceTime: '20:00',
      });
      expect(parsed.success).toBe(false);
    });

    it('rejects attendanceDay that is included in readingDays', () => {
      const parsed = updateScheduleSettingsSchema.safeParse({
        batchId: BATCH_ID,
        readingDays: [1, 2, 3, 4, 5],
        attendanceDay: 3,
        attendanceTime: '20:00',
      });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.flatten().fieldErrors.attendanceDay).toBeDefined();
      }
    });

    it('rejects break endDate before startDate', () => {
      const parsed = createBatchBreakSchema.safeParse({
        batchId: BATCH_ID,
        title: 'Invalid Break',
        startDate: '2026-12-10',
        endDate: '2026-12-05',
      });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.flatten().fieldErrors.endDate).toBeDefined();
      }
    });
  });

  describe('2. Batch Admin Flow (Propagate to All Pace Groups in Postgres)', () => {
    it('updates the batch row and propagates readingDays, attendanceDay, and attendanceTime to all pace groups in a single transaction', async () => {
      mockRequireBatchAccess.mockResolvedValueOnce(BATCH_ADMIN_USER);

      const txUpdateCalls: Array<{ values: Record<string, unknown> }> = [];
      mockTransaction.mockImplementationOnce(
        async (callback: (tx: unknown) => Promise<unknown>) => {
          let callIndex = 0;
          const tx = {
            update: () => ({
              set: (values: Record<string, unknown>) => {
                txUpdateCalls.push({ values });
                return {
                  where: () => ({
                    returning: async () => {
                      callIndex += 1;
                      if (callIndex === 1) {
                        return [
                          {
                            id: BATCH_ID,
                            readingDays: [1, 2, 3, 4],
                            attendanceDay: 5,
                            attendanceTime: '18:30',
                          },
                        ];
                      }
                      return [{ id: GROUP_A_ID }, { id: GROUP_B_ID }];
                    },
                  }),
                };
              },
            }),
          };
          return callback(tx);
        },
      );

      const formData = new FormData();
      formData.append('batchId', BATCH_ID);
      for (const day of [1, 2, 3, 4]) {
        formData.append('readingDays', String(day));
      }
      formData.append('attendanceDay', '5');
      formData.append('attendanceTime', '18:30');

      const result = await saveScheduleSettingsAction(null, formData);

      expect(mockRequireBatchAccess).toHaveBeenCalledWith(BATCH_ID);
      expect(result?.ok).toBe(true);
      expect(result?.data).toMatchObject({
        scope: 'batch',
        batchId: BATCH_ID,
        paceGroupId: null,
        readingDays: [1, 2, 3, 4],
        attendanceDay: 5,
        attendanceTime: '18:30',
        updatedPaceGroupCount: 2,
      });
      // Batch update + pace_groups propagation inside the same transaction
      expect(txUpdateCalls).toHaveLength(2);
      expect(txUpdateCalls[0].values).toMatchObject({
        readingDays: [1, 2, 3, 4],
        attendanceDay: 5,
        attendanceTime: '18:30',
      });
      expect(txUpdateCalls[1].values).toMatchObject({
        readingDays: [1, 2, 3, 4],
        attendanceDay: 5,
        attendanceTime: '18:30',
      });
    });
  });

  describe('3. Pace Admin Security & Isolation (Latest Change Wins)', () => {
    it('updates only the assigned pace group row', async () => {
      mockRequirePaceGroupAccess.mockResolvedValueOnce(PACE_ADMIN_A_USER);
      mockSelect.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi
              .fn()
              .mockResolvedValueOnce([{ id: GROUP_A_ID, batchId: BATCH_ID }]),
          }),
        }),
      });
      mockUpdate.mockReturnValueOnce({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValueOnce([
              {
                id: GROUP_A_ID,
                batchId: BATCH_ID,
                readingDays: [0, 2, 4],
                attendanceDay: 6,
                attendanceTime: '21:00',
              },
            ]),
          }),
        }),
      });

      const formData = new FormData();
      formData.append('batchId', BATCH_ID);
      formData.append('paceGroupId', GROUP_A_ID);
      for (const day of [0, 2, 4]) {
        formData.append('readingDays', String(day));
      }
      formData.append('attendanceDay', '6');
      formData.append('attendanceTime', '21:00');

      const result = await saveScheduleSettingsAction(null, formData);

      expect(mockRequirePaceGroupAccess).toHaveBeenCalledWith(GROUP_A_ID);
      expect(mockTransaction).not.toHaveBeenCalled();
      expect(result?.ok).toBe(true);
      expect(result?.data).toMatchObject({
        scope: 'group',
        paceGroupId: GROUP_A_ID,
        readingDays: [0, 2, 4],
        attendanceDay: 6,
        attendanceTime: '21:00',
      });
    });

    it('rejects pace admin attempting to modify the batch default', async () => {
      mockRequireBatchAccess.mockRejectedValueOnce(
        new AuthzErrorClass(
          'FORBIDDEN',
          'You are not an assigned admin for this batch.',
        ),
      );

      const formData = new FormData();
      formData.append('batchId', BATCH_ID);
      formData.append('readingDays', '1');
      formData.append('attendanceDay', '6');
      formData.append('attendanceTime', '20:00');

      const result = await saveScheduleSettingsAction(null, formData);

      expect(result?.ok).toBe(false);
      expect(result?.errors?.formErrors).toContain(
        'You are not an assigned admin for this batch.',
      );
    });

    it('rejects pace admin attempting to modify another pace group', async () => {
      mockRequirePaceGroupAccess.mockRejectedValueOnce(
        new AuthzErrorClass(
          'FORBIDDEN',
          'You are not assigned to this batch or pace group.',
        ),
      );

      const formData = new FormData();
      formData.append('batchId', BATCH_ID);
      formData.append('paceGroupId', GROUP_B_ID);
      formData.append('readingDays', '1');
      formData.append('attendanceDay', '6');
      formData.append('attendanceTime', '20:00');

      const result = await saveScheduleSettingsAction(null, formData);

      expect(mockRequirePaceGroupAccess).toHaveBeenCalledWith(GROUP_B_ID);
      expect(result?.ok).toBe(false);
      expect(result?.errors?.formErrors).toContain(
        'You are not assigned to this batch or pace group.',
      );
    });

    it('rejects creating a break when paceGroupId belongs to a different batch', async () => {
      mockRequirePaceGroupAccess.mockResolvedValueOnce(BATCH_ADMIN_USER);
      mockSelect.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi
              .fn()
              .mockResolvedValueOnce([
                { id: GROUP_B_ID, batchId: OTHER_BATCH_ID },
              ]),
          }),
        }),
      });

      const formData = new FormData();
      formData.append('batchId', BATCH_ID);
      formData.append('paceGroupId', GROUP_B_ID);
      formData.append('title', 'Cross-batch break');
      formData.append('startDate', '2026-12-10');
      formData.append('endDate', '2026-12-12');

      const result = await createBatchBreakAction(null, formData);

      expect(result?.ok).toBe(false);
      expect(result?.errors?.fieldErrors?.paceGroupId).toEqual([
        'The selected pace group does not belong to this batch.',
      ]);
      expect(mockInsert).not.toHaveBeenCalled();
    });

    it('rejects pace admin attempting to create a "Whole batch" break', async () => {
      mockRequireBatchAccess.mockRejectedValueOnce(
        new AuthzErrorClass(
          'FORBIDDEN',
          'You are not an assigned admin for this batch.',
        ),
      );

      const formData = new FormData();
      formData.append('batchId', BATCH_ID);
      formData.append('title', 'Unauthorized Batch Break');
      formData.append('startDate', '2026-12-01');
      formData.append('endDate', '2026-12-05');

      const result = await createBatchBreakAction(null, formData);

      expect(result?.ok).toBe(false);
      expect(result?.errors?.formErrors).toContain(
        'You are not an assigned admin for this batch.',
      );
    });

    it('rejects pace admin attempting to delete a "Whole batch" break', async () => {
      mockSelect.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValueOnce([
              {
                id: BREAK_BATCH_ID,
                batchId: BATCH_ID,
                paceGroupId: null,
                title: 'Global Break',
              },
            ]),
          }),
        }),
      });
      mockRequireBatchAccess.mockRejectedValueOnce(
        new AuthzErrorClass(
          'FORBIDDEN',
          'You are not an assigned admin for this batch.',
        ),
      );

      const formData = new FormData();
      formData.append('breakId', BREAK_BATCH_ID);
      formData.append('batchId', BATCH_ID);

      const result = await deleteBatchBreakAction(null, formData);

      expect(mockRequireBatchAccess).toHaveBeenCalledWith(BATCH_ID);
      expect(result?.ok).toBe(false);
      expect(result?.errors?.formErrors).toContain(
        'You are not an assigned admin for this batch.',
      );
    });

    it('rejects pace admin attempting to delete another group break', async () => {
      mockSelect.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValueOnce([
              {
                id: BREAK_GROUP_ID,
                batchId: BATCH_ID,
                paceGroupId: GROUP_B_ID,
                title: 'Group B Break',
              },
            ]),
          }),
        }),
      });
      mockRequirePaceGroupAccess.mockRejectedValueOnce(
        new AuthzErrorClass(
          'FORBIDDEN',
          'You are not assigned to this batch or pace group.',
        ),
      );

      const formData = new FormData();
      formData.append('breakId', BREAK_GROUP_ID);
      formData.append('batchId', BATCH_ID);

      const result = await deleteBatchBreakAction(null, formData);

      expect(mockRequirePaceGroupAccess).toHaveBeenCalledWith(GROUP_B_ID);
      expect(result?.ok).toBe(false);
      expect(result?.errors?.formErrors).toContain(
        'You are not assigned to this batch or pace group.',
      );
    });
  });
});

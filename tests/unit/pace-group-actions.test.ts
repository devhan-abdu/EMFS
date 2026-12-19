import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const { AuthzErrorClass, mockRequireBatchAccess, mockRequireRole } = vi.hoisted(
  () => {
    class AuthzError extends Error {
      constructor(message: string) {
        super(message);
        this.name = 'AuthzError';
      }
    }

    return {
      AuthzErrorClass: AuthzError,
      mockRequireBatchAccess: vi.fn(),
      mockRequireRole: vi.fn(),
    };
  },
);

vi.mock('@/lib/auth/authorize', () => ({
  AuthzError: AuthzErrorClass,
  requireBatchAccess: (...args: unknown[]) => mockRequireBatchAccess(...args),
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
}));

const serviceMocks = vi.hoisted(() => ({
  getPaceGroupById: vi.fn(),
  archivePaceGroup: vi.fn(),
  reactivatePaceGroup: vi.fn(),
}));

vi.mock('@/lib/services/pace-groups/pace-group', () => ({
  getPaceGroupById: (...args: unknown[]) =>
    serviceMocks.getPaceGroupById(...args),
  archivePaceGroup: (...args: unknown[]) =>
    serviceMocks.archivePaceGroup(...args),
  reactivatePaceGroup: (...args: unknown[]) =>
    serviceMocks.reactivatePaceGroup(...args),
  PaceGroupError: class PaceGroupError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  },
}));

import {
  archivePaceGroupAction,
  reactivatePaceGroupAction,
} from '@/actions/pace-group';

beforeEach(() => {
  vi.resetAllMocks();
});

describe('archivePaceGroupAction boundary', () => {
  it('checks role before validating input', async () => {
    mockRequireRole.mockRejectedValue(
      new AuthzErrorClass('Batch-admin access is required.'),
    );

    await expect(archivePaceGroupAction({})).rejects.toThrow(
      'Batch-admin access is required.',
    );
    expect(mockRequireRole).toHaveBeenCalledWith([
      'batch_admin',
      'super_admin',
    ]);
  });

  it('still checks access to the group batch before archiving', async () => {
    const paceGroupId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    serviceMocks.getPaceGroupById.mockResolvedValue({
      id: paceGroupId,
      batchId: 'batch-1',
    });
    mockRequireBatchAccess.mockRejectedValue(
      new AuthzErrorClass('You do not have access to this batch.'),
    );

    const result = await archivePaceGroupAction({ paceGroupId });

    expect(result.ok).toBe(false);
    expect(mockRequireRole).toHaveBeenCalledWith([
      'batch_admin',
      'super_admin',
    ]);
    expect(mockRequireBatchAccess).toHaveBeenCalledWith('batch-1');
    expect(serviceMocks.archivePaceGroup).not.toHaveBeenCalled();
  });
});

describe('reactivatePaceGroupAction boundary', () => {
  it('checks role before validating input', async () => {
    mockRequireRole.mockRejectedValue(
      new AuthzErrorClass('Batch-admin access is required.'),
    );

    await expect(reactivatePaceGroupAction({})).rejects.toThrow(
      'Batch-admin access is required.',
    );
    expect(mockRequireRole).toHaveBeenCalledWith([
      'batch_admin',
      'super_admin',
    ]);
  });

  it('authorizes batch access before reactivating and revalidates the group page', async () => {
    const paceGroupId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    const batchId = 'e47ac10b-58cc-4372-a567-0e02b2c3d479';
    serviceMocks.getPaceGroupById.mockResolvedValue({
      id: paceGroupId,
      batchId,
    });
    mockRequireBatchAccess.mockResolvedValue({});
    serviceMocks.reactivatePaceGroup.mockResolvedValue({
      id: paceGroupId,
      batchId,
      archived: false,
    });

    const result = await reactivatePaceGroupAction({ paceGroupId });

    expect(result.ok).toBe(true);
    expect(mockRequireBatchAccess).toHaveBeenCalledWith(batchId);
    expect(serviceMocks.reactivatePaceGroup).toHaveBeenCalledWith({
      paceGroupId,
    });
  });

  it('does not reactivate when batch access is denied', async () => {
    const paceGroupId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    serviceMocks.getPaceGroupById.mockResolvedValue({
      id: paceGroupId,
      batchId: 'batch-1',
    });
    mockRequireBatchAccess.mockRejectedValue(
      new AuthzErrorClass('You do not have access to this batch.'),
    );

    const result = await reactivatePaceGroupAction({ paceGroupId });

    expect(result.ok).toBe(false);
    expect(serviceMocks.reactivatePaceGroup).not.toHaveBeenCalled();
  });
});

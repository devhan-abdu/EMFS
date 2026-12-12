import { describe, it, expect, vi, beforeEach } from 'vitest';

// 1. Bypass Next.js server-only restriction
vi.mock('server-only', () => ({}));

// 2. Mock database
vi.mock('@/db', () => ({
  db: {
    transaction: vi.fn(),
    query: {},
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

// 3. Mock Next.js cache
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

// 4. Mock session user
vi.mock('@/lib/auth/session', () => ({
  requireUser: vi.fn().mockResolvedValue({
    user: { id: 'user-1', email: 'test@example.com' },
    session: { id: 'session-1' },
  }),
}));

// 5. Shared AuthzError class definition
const {
  AuthzErrorClass,
  PaceAdminErrorClass,
  mockRequireBatchAccess,
  mockRequireRole,
} = vi.hoisted(() => {
  class AuthzError extends Error {
    code: string;
    constructor(message: string, code = 'FORBIDDEN') {
      super(message);
      this.name = 'AuthzError';
      this.code = code;
    }
  }

  class PaceAdminError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  }

  return {
    AuthzErrorClass: AuthzError,
    PaceAdminErrorClass: PaceAdminError,
    mockRequireBatchAccess: vi.fn(),
    mockRequireRole: vi.fn(),
  };
});

// 6. Mock authorize module
vi.mock('@/lib/auth/authorize', () => ({
  AuthzError: AuthzErrorClass,
  requireBatchAccess: (...args: unknown[]) => mockRequireBatchAccess(...args),
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
}));

// 7. Mock service layer dependencies
const serviceMocks = {
  getPaceGroupById: vi.fn(),
  assignPaceAdmin: vi.fn(),
  getPaceAdminAssignmentById: vi.fn(),
  removePaceAdminAssignment: vi.fn(),
};

vi.mock('@/lib/services/pace-groups/pace-group', () => ({
  getPaceGroupById: (...args: unknown[]) =>
    serviceMocks.getPaceGroupById(...args),
}));

vi.mock('@/lib/services/pace-groups/pace-admin-assignment', () => ({
  getPaceAdminAssignmentById: (...args: unknown[]) =>
    serviceMocks.getPaceAdminAssignmentById(...args),
  assignPaceAdmin: (...args: unknown[]) =>
    serviceMocks.assignPaceAdmin(...args),
  removePaceAdminAssignment: (...args: unknown[]) =>
    serviceMocks.removePaceAdminAssignment(...args),
  PaceAdminError: PaceAdminErrorClass,
}));

import {
  assignPaceAdminAction,
  removePaceAdminAssignmentAction,
} from '@/actions/pace-admin';

beforeEach(() => {
  vi.resetAllMocks();
});

describe('assignPaceAdminAction Boundary', () => {
  it('fails schema validation on invalid inputs', async () => {
    const result = await assignPaceAdminAction({
      profileId: 'not-a-uuid',
      paceGroupId: '44444444-4444-4444-4444-444444444444',
      duty: 'invalid-duty',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.fieldErrors).toHaveProperty('profileId');
      expect(result.errors.fieldErrors).not.toHaveProperty('duty');
    }
  });

  it('checks role before validating input', async () => {
    mockRequireRole.mockRejectedValue(
      new AuthzErrorClass('Batch-admin access is required.', 'FORBIDDEN'),
    );

    await expect(assignPaceAdminAction({})).rejects.toThrow(
      'Batch-admin access is required.',
    );
    expect(mockRequireRole).toHaveBeenCalledWith([
      'batch_admin',
      'super_admin',
    ]);
  });

  it('returns formatted error if user lacks authorization for batch', async () => {
    const validPaceGroupId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    const validProfileId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';

    serviceMocks.getPaceGroupById.mockResolvedValue({
      id: validPaceGroupId,
      batchId: 'batch-1',
    });

    mockRequireBatchAccess.mockRejectedValue(
      new AuthzErrorClass('You do not have access to this batch.', 'FORBIDDEN'),
    );

    const result = await assignPaceAdminAction({
      profileId: validProfileId,
      paceGroupId: validPaceGroupId,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.formErrors).toContain(
        'You do not have access to this batch.',
      );
    }
  });

  it('accepts a group-level assignment without a duty and forwards the actor', async () => {
    const paceGroupId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    const profileId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
    const actorProfileId = 'e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12';
    serviceMocks.getPaceGroupById.mockResolvedValue({
      id: paceGroupId,
      batchId: 'batch-1',
    });
    mockRequireBatchAccess.mockResolvedValue({
      profile: { id: actorProfileId },
    });
    serviceMocks.assignPaceAdmin.mockResolvedValue({
      id: 'assignment-1',
      profileId,
      paceGroupId,
    });

    const result = await assignPaceAdminAction({ profileId, paceGroupId });

    expect(result.ok).toBe(true);
    expect(serviceMocks.assignPaceAdmin).toHaveBeenCalledWith(
      { profileId, paceGroupId },
      actorProfileId,
    );
  });

  it('maps duplicate group assignments to the profile field', async () => {
    const paceGroupId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    const profileId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
    serviceMocks.getPaceGroupById.mockResolvedValue({
      id: paceGroupId,
      batchId: 'batch-1',
    });
    mockRequireBatchAccess.mockResolvedValue({ profile: { id: 'actor-1' } });
    serviceMocks.assignPaceAdmin.mockRejectedValue(
      new PaceAdminErrorClass(
        'DUPLICATE_ASSIGNMENT',
        'This person is already assigned to this pace group.',
      ),
    );

    const result = await assignPaceAdminAction({ profileId, paceGroupId });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.fieldErrors.profileId).toContain(
        'This person is already assigned to this pace group.',
      );
      expect(result.errors.fieldErrors).not.toHaveProperty('duty');
    }
  });
});

describe('removePaceAdminAssignmentAction Boundary', () => {
  it('checks role before validating input', async () => {
    mockRequireRole.mockRejectedValue(
      new AuthzErrorClass('Batch-admin access is required.', 'FORBIDDEN'),
    );

    await expect(removePaceAdminAssignmentAction({})).rejects.toThrow(
      'Batch-admin access is required.',
    );
    expect(mockRequireRole).toHaveBeenCalledWith([
      'batch_admin',
      'super_admin',
    ]);
  });

  it('does not remove an assignment when its pace group is missing', async () => {
    const assignmentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
    const paceGroupId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
    serviceMocks.getPaceAdminAssignmentById.mockResolvedValue({
      id: assignmentId,
      paceGroupId,
    });
    serviceMocks.getPaceGroupById.mockResolvedValue(null);

    const result = await removePaceAdminAssignmentAction({ assignmentId });

    expect(result.ok).toBe(false);
    expect(mockRequireRole).toHaveBeenCalledWith([
      'batch_admin',
      'super_admin',
    ]);
    expect(serviceMocks.removePaceAdminAssignment).not.toHaveBeenCalled();
  });
});

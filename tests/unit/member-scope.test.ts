import { describe, expect, it, vi } from 'vitest';

const { resolvePaceGroupGrant, AuthzError } = vi.hoisted(() => {
  class AuthzError extends Error {
    code: 'UNAUTHENTICATED' | 'FORBIDDEN';
    constructor(code: 'UNAUTHENTICATED' | 'FORBIDDEN', message: string) {
      super(message);
      this.code = code;
      this.name = 'AuthzError';
    }
  }
  return { resolvePaceGroupGrant: vi.fn(), AuthzError };
});

vi.mock('server-only', () => ({}));

vi.mock('@/lib/auth/authorize', () => ({
  AuthzError,
  resolvePaceGroupGrant: (...args: unknown[]) => resolvePaceGroupGrant(...args),
}));

vi.mock('@/db', () => ({ db: {} }));

import type { CurrentUser } from '@/lib/auth/session';
import {
  memberScopeFromGrant,
  resolveMemberScope,
} from '@/lib/services/curriculum/members';

const user = {
  authUserId: 'auth',
  email: 'pace@emfs.org',
  via: 'web',
  profile: { id: 'profile-pace' },
} as CurrentUser;

describe('member scope', () => {
  it('gives super admin and batch admin the full roster', () => {
    expect(memberScopeFromGrant('super_admin', 'profile-pace')).toEqual({
      kind: 'all',
    });
    expect(memberScopeFromGrant('batch_admin', 'profile-pace')).toEqual({
      kind: 'all',
    });
  });

  it('limits a pace admin to their own assignments', () => {
    expect(memberScopeFromGrant('pace_admin', 'profile-pace')).toEqual({
      kind: 'assigned',
      adminProfileId: 'profile-pace',
    });
  });

  it('uses the pace-group grant and does not invent a scope when access fails', async () => {
    resolvePaceGroupGrant.mockResolvedValueOnce('batch_admin');
    await expect(resolveMemberScope(user, 'group-1')).resolves.toEqual({
      kind: 'all',
    });

    resolvePaceGroupGrant.mockRejectedValueOnce(
      new AuthzError('FORBIDDEN', 'Pace group not found.'),
    );
    await expect(resolveMemberScope(user, 'missing')).rejects.toBeInstanceOf(
      AuthzError,
    );
  });
});

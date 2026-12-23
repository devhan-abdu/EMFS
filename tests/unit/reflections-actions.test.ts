import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({ db: {} }));

const {
  mockRequireSession,
  mockCreateReflectionForProfile,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockRequireSession: vi.fn(),
  mockCreateReflectionForProfile: vi.fn(),
  mockRevalidatePath: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock('@/lib/auth/authorize', async () => {
  const actual = await vi.importActual<typeof import('@/lib/auth/authorize')>(
    '@/lib/auth/authorize',
  );
  return {
    ...actual,
    requireSession: mockRequireSession,
  };
});

vi.mock('@/lib/services/reflections', async () => {
  const actual = await vi.importActual<
    typeof import('@/lib/services/reflections')
  >('@/lib/services/reflections');
  return {
    ...actual,
    createReflectionForProfile: mockCreateReflectionForProfile,
  };
});

import { AuthzError } from '@/lib/auth/authorize';
import { ReflectionError } from '@/lib/services/reflections';
import { createReflectionAction } from '@/actions/reflections';

const SESSION_PROFILE_ID = '11111111-1111-4111-8111-111111111111';
const SPOOFED_PROFILE_ID = '22222222-2222-4222-8222-222222222222';
const BOOK_ID = '33333333-3333-4333-8333-333333333333';

function makeFormData(entries: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    formData.set(key, value);
  }
  return formData;
}

describe('createReflectionAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSession.mockResolvedValue({
      authUserId: 'auth-1',
      email: 'member@example.com',
      via: 'web',
      profile: { id: SESSION_PROFILE_ID },
    });
  });

  it('rejects unauthenticated callers', async () => {
    mockRequireSession.mockRejectedValue(
      new AuthzError('UNAUTHENTICATED', 'You must be signed in.'),
    );

    const result = await createReflectionAction(
      null,
      makeFormData({
        bookId: BOOK_ID,
        title: 'Title',
        content: 'Content',
      }),
    );

    expect(result?.ok).toBe(false);
    expect(result?.errors?.formErrors).toEqual(['You must be signed in.']);
    expect(mockCreateReflectionForProfile).not.toHaveBeenCalled();
  });

  it('returns structured field errors on invalid input and preserves fields', async () => {
    const result = await createReflectionAction(
      null,
      makeFormData({
        bookId: 'invalid-uuid',
        title: '  ',
        content: 'Some text',
        visibility: 'private',
      }),
    );

    expect(result?.ok).toBe(false);
    expect(result?.errors?.fieldErrors.bookId?.length).toBeGreaterThan(0);
    expect(result?.errors?.fieldErrors.title?.length).toBeGreaterThan(0);
    expect(result?.fields?.content).toBe('Some text');
    expect(mockCreateReflectionForProfile).not.toHaveBeenCalled();
  });

  it('derives actor from server session, sanitizes rich text, ignores spoofed profileId, and revalidates paths on success', async () => {
    const postedAt = new Date('2026-12-21T12:00:00Z');
    mockCreateReflectionForProfile.mockResolvedValue({
      id: 'refl-1',
      bookId: BOOK_ID,
      title: 'A quiet lesson',
      visibility: 'private',
      postedAt,
    });

    const result = await createReflectionAction(
      null,
      makeFormData({
        bookId: BOOK_ID,
        title: 'A quiet lesson',
        content:
          '<b>Daily reading</b> brings clarity.<script>alert(1)</script>',
        visibility: 'private',
        profileId: SPOOFED_PROFILE_ID,
        attendanceNumber: '3',
      }),
    );

    expect(mockCreateReflectionForProfile).toHaveBeenCalledWith(
      SESSION_PROFILE_ID,
      {
        bookId: BOOK_ID,
        title: 'A quiet lesson',
        content: '<b>Daily reading</b> brings clarity.',
        visibility: 'private',
      },
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith('/me/reflections');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/me/reflections/new');
    expect(result).toEqual({
      ok: true,
      data: {
        id: 'refl-1',
        bookId: BOOK_ID,
        title: 'A quiet lesson',
        visibility: 'private',
        postedAt: postedAt.toISOString(),
      },
    });
  });

  it('maps domain ReflectionError with field onto fieldErrors', async () => {
    mockCreateReflectionForProfile.mockRejectedValue(
      new ReflectionError(
        'BOOK_NOT_ELIGIBLE',
        'Selected book is not part of your pace group curriculum.',
        'bookId',
      ),
    );

    const result = await createReflectionAction(
      null,
      makeFormData({
        bookId: BOOK_ID,
        title: 'Valid title',
        content: 'Valid content',
        visibility: 'public',
      }),
    );

    expect(result?.ok).toBe(false);
    expect(result?.errors?.fieldErrors.bookId).toEqual([
      'Selected book is not part of your pace group curriculum.',
    ]);
  });

  it('sanitizes unexpected database errors without leaking internals', async () => {
    mockCreateReflectionForProfile.mockRejectedValue(
      new Error('FATAL: password authentication failed for postgres://secret'),
    );

    const result = await createReflectionAction(
      null,
      makeFormData({
        bookId: BOOK_ID,
        title: 'Valid title',
        content: 'Valid content',
        visibility: 'private',
      }),
    );

    expect(result?.ok).toBe(false);
    expect(result?.errors?.formErrors[0]).not.toContain('postgres://');
    expect(result?.errors?.formErrors[0]).not.toContain('FATAL');
  });
});

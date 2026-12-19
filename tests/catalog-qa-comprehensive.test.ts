import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createBookAction,
  reorderCatalogSlotsAction,
} from '../actions/catalog';
import { createBookWithCover } from '../lib/services/catalog/create-book';
import { reorderCatalogSlots } from '../lib/services/catalog/reorder-catalog';
import {
  createBookSchema,
  reorderSlotsSchema,
} from '../lib/validations/catalog';

const mockUploadToCloudinary = vi.hoisted(() => vi.fn());
const mockDeleteFromCloudinary = vi.hoisted(() => vi.fn());

vi.mock('../lib/services/catalog/cloudinary', () => ({
  uploadToCloudinary: mockUploadToCloudinary,
  isCloudinaryUrl: (url: string) => url.includes('res.cloudinary.com'),
  deleteFromCloudinary: mockDeleteFromCloudinary,
}));

const { mockRequireSuperAdmin, AuthzErrorMock } = vi.hoisted(() => {
  class AuthzErrorMock extends Error {
    code: 'UNAUTHENTICATED' | 'FORBIDDEN';
    constructor(code: 'UNAUTHENTICATED' | 'FORBIDDEN', message: string) {
      super(message);
      this.code = code;
    }
  }

  const mockRequireSuperAdmin = vi.fn();
  return { mockRequireSuperAdmin, AuthzErrorMock };
});

const mocks = vi.hoisted(() => {
  const transactionMock = vi.fn();

  return { transactionMock };
});

const { transactionMock } = mocks;

vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({
  db: {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(async () => []),
        })),
      })),
    })),
    transaction: mocks.transactionMock,
  },
}));

vi.mock('@/lib/auth/authorize', () => ({
  AuthzError: AuthzErrorMock,
  requireSuperAdmin: mockRequireSuperAdmin,
  authzErrorToFieldError: vi.fn(
    (error: InstanceType<typeof AuthzErrorMock>) => ({
      field: 'auth',
      message: error.message,
      code: error.code,
    }),
  ),
}));

function mockBookCreateTransaction(
  maxOrder: number,
  bookId = 'book-created',
  failBookInsert?: Error,
) {
  transactionMock.mockImplementation(async (callback) => {
    let insertCount = 0;
    const tx = {
      select: vi.fn(() => ({
        from: vi.fn(async () => [{ maxOrder }]),
      })),
      insert: vi.fn(() => ({
        values: vi.fn((data) => ({
          returning: vi.fn(async () => {
            const isBookInsert = insertCount++ === 1;
            if (isBookInsert && failBookInsert) throw failBookInsert;
            return [
              {
                id: isBookInsert ? bookId : 'slot-created',
                ...data,
              },
            ];
          }),
        })),
      })),
    };

    return callback(tx);
  });
}

describe('Comprehensive QA Test Suite - EMFS Catalog', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockUploadToCloudinary.mockResolvedValue({
      secureUrl:
        'https://res.cloudinary.com/demo/image/upload/v1/emfs-covers/test.webp',
      publicId: 'emfs-covers/test',
    });
    mockDeleteFromCloudinary.mockResolvedValue(undefined);
  });

  /* -------------------------------------------------------------------------- */
  /*                              1. CREATE BOOK                                */
  /* -------------------------------------------------------------------------- */
  describe('1. CREATE BOOK', () => {
    it('valid creation with metadata and automatic sequence_order', async () => {
      mockBookCreateTransaction(5, 'book-new');

      const result = await createBookWithCover({
        title: 'Atomic Habits',
        author: 'James Clear',
        pageCount: 200,
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.id).toBe('book-new');
        expect(result.data.title).toBe('Atomic Habits');
        expect(result.data.sequenceOrder).toBeDefined();
      }
    });

    it('rejects missing title', () => {
      const parsed = createBookSchema.safeParse({ pageCount: 100 });
      expect(parsed.success).toBe(false);
    });

    it('ignores removed edition metadata', () => {
      const parsed = createBookSchema.safeParse({
        title: 'Book',
        pageCount: 100,
        language: 'am',
        pairedBookId: 'legacy-id',
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect('language' in parsed.data).toBe(false);
        expect('pairedBookId' in parsed.data).toBe(false);
      }
    });

    it('supports optional author', () => {
      const withAuthor = createBookSchema.safeParse({
        title: 'Book',
        author: 'Author',
        pageCount: 100,
      });
      const withoutAuthor = createBookSchema.safeParse({
        title: 'Book',
        pageCount: 100,
      });
      expect(withAuthor.success).toBe(true);
      expect(withoutAuthor.success).toBe(true);
    });

    it('supports creation with cover upload and without cover', async () => {
      const validPng = await sharp({
        create: {
          width: 400,
          height: 400,
          channels: 3,
          background: { r: 255, g: 0, b: 0 },
        },
      })
        .png()
        .toBuffer();

      mockBookCreateTransaction(0, 'book-1');

      // With cover
      const withCover = await createBookWithCover({
        title: 'Book with cover',
        pageCount: 200,
        cover: { body: new Uint8Array(validPng), declaredType: 'image/png' },
      });
      expect(withCover.ok).toBe(true);
      if (withCover.ok) {
        expect(withCover.data.coverUrl).toBe(
          'https://res.cloudinary.com/demo/image/upload/v1/emfs-covers/test.webp',
        );
      }

      // Without cover
      const withoutCover = await createBookWithCover({
        title: 'Book without cover',
        pageCount: 200,
      });
      expect(withoutCover.ok).toBe(true);
      if (withoutCover.ok) {
        expect(withoutCover.data.coverUrl).toBeUndefined();
      }
    });

    it('strips client-provided sequence_order and auto-assigns server sequence_order', async () => {
      const clientInput = {
        title: 'Malicious Book',
        pageCount: 200,
        sequenceOrder: 9999, // Should be ignored
      };

      mockBookCreateTransaction(10, 'b1');
      const result = await createBookWithCover(clientInput);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.data.sequenceOrder).toBe(11);
    });

    it('enforces authorization: unauthenticated, non-super-admin, super-admin', async () => {
      // 1. Unauthenticated
      mockRequireSuperAdmin.mockRejectedValueOnce(
        new AuthzErrorMock('UNAUTHENTICATED', 'You must be signed in.'),
      );
      const unauth = await createBookAction({
        title: 'B',
        pageCount: 100,
      });
      expect(unauth.ok).toBe(false);
      if (!unauth.ok) expect(unauth.errors[0].code).toBe('UNAUTHENTICATED');

      // 2. Non-super-admin (batch_admin)
      mockRequireSuperAdmin.mockRejectedValueOnce(
        new AuthzErrorMock('FORBIDDEN', "Role 'batch_admin' is not permitted."),
      );
      const forbidden = await createBookAction({
        title: 'B',
        pageCount: 100,
      });
      expect(forbidden.ok).toBe(false);
      if (!forbidden.ok) expect(forbidden.errors[0].code).toBe('FORBIDDEN');

      // 3. Super admin
      mockRequireSuperAdmin.mockResolvedValueOnce({
        authUserId: 'sa-1',
        email: 'admin@example.com',
        profile: {
          id: 'p-1',
          authUserId: 'sa-1',
          role: 'super_admin',
          firstName: 'Super',
          fatherName: 'Admin',
          grandfatherName: null,
          telegramUsername: null,
          phone: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
      mockBookCreateTransaction(1, 'b1');
      const allowed = await createBookAction({
        title: 'B',
        pageCount: 100,
      });
      expect(allowed.ok).toBe(true);
    });
  });

  /* -------------------------------------------------------------------------- */
  /*                                3. REORDER                                  */
  /* -------------------------------------------------------------------------- */
  describe('3. REORDER', () => {
    it('moves slot forward (e.g. 2 -> 4) and shifts intermediate slots contiguously', async () => {
      const updates: Array<{ sequenceOrder: unknown }> = [];
      const txMock = {
        select: vi.fn(),
      };
      txMock.select
        .mockReturnValueOnce({
          from: vi.fn(() => ({
            where: vi.fn(async () => [{ maxSlot: 5 }]),
          })),
        })
        .mockReturnValueOnce({
          from: vi.fn(() => ({
            where: vi.fn(() => ({ limit: vi.fn(async () => [{ id: 'b2' }]) })),
          })),
        });
      Object.assign(txMock, {
        update: vi.fn(() => ({
          set: vi.fn((data) => {
            updates.push(data);
            return { where: vi.fn(async () => undefined) };
          }),
        })),
      });
      transactionMock.mockImplementation(
        async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock),
      );

      const result = await reorderCatalogSlots({ fromSlot: 2, toSlot: 4 });
      expect(result.ok).toBe(true);

      expect(updates[0].sequenceOrder).toBe(6);
      // Step 2: Shift (2..4] down
      expect(updates[1].sequenceOrder).toBeDefined();
      // Step 3: Place at 4
      expect(updates[3].sequenceOrder).toBe(4);
    });

    it('moves first slot (1 -> 3) and last slot (5 -> 1)', async () => {
      const txMock = {
        select: vi.fn(),
        update: vi.fn(() => ({
          set: vi.fn(() => ({ where: vi.fn(async () => undefined) })),
        })),
      };

      txMock.select
        .mockReturnValueOnce({
          from: vi.fn(() => ({
            where: vi.fn(async () => [{ maxSlot: 5 }]),
          })),
        })
        .mockReturnValueOnce({
          from: vi.fn(() => ({
            where: vi.fn(() => ({ limit: vi.fn(async () => [{ id: 'b1' }]) })),
          })),
        })
        .mockReturnValueOnce({
          from: vi.fn(() => ({
            where: vi.fn(async () => [{ maxSlot: 5 }]),
          })),
        })
        .mockReturnValueOnce({
          from: vi.fn(() => ({
            where: vi.fn(() => ({ limit: vi.fn(async () => [{ id: 'b5' }]) })),
          })),
        });

      transactionMock.mockImplementation(
        async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock),
      );

      const moveFirst = await reorderCatalogSlots({ fromSlot: 1, toSlot: 3 });
      expect(moveFirst.ok).toBe(true);

      const moveLast = await reorderCatalogSlots({ fromSlot: 5, toSlot: 1 });
      expect(moveLast.ok).toBe(true);
    });

    it('rolls back on database transaction failure', async () => {
      transactionMock.mockRejectedValueOnce(new Error('Deadlock detected'));

      await expect(
        reorderCatalogSlots({ fromSlot: 2, toSlot: 4 }),
      ).rejects.toThrow('Deadlock detected');
    });
  });

  /* -------------------------------------------------------------------------- */
  /*                             4. FAILURE TESTING                             */
  /* -------------------------------------------------------------------------- */
  describe('5. FAILURE TESTING & ORPHAN CLEANUP', () => {
    it('cleans up orphaned Cloudinary cover when DB insert fails', async () => {
      mockBookCreateTransaction(0, 'unused', new Error('DB connection lost'));

      const validPng = await sharp({
        create: {
          width: 300,
          height: 300,
          channels: 3,
          background: { r: 0, g: 255, b: 0 },
        },
      })
        .png()
        .toBuffer();

      await expect(
        createBookWithCover({
          title: 'Failed Book',
          pageCount: 200,
          cover: { body: new Uint8Array(validPng), declaredType: 'image/png' },
        }),
      ).rejects.toThrow('DB connection lost');

      expect(mockDeleteFromCloudinary).toHaveBeenCalledTimes(1);
    });
  });
});

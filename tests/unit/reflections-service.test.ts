import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockFindFirstBatchMembership,
  mockFindFirstPaceGroupMembership,
  mockFindFirstPaceGroup,
  mockSelect,
  mockSelectDistinct,
  mockInsert,
  mockTransaction,
} = vi.hoisted(() => ({
  mockFindFirstBatchMembership: vi.fn(),
  mockFindFirstPaceGroupMembership: vi.fn(),
  mockFindFirstPaceGroup: vi.fn(),
  mockSelect: vi.fn(),
  mockSelectDistinct: vi.fn(),
  mockInsert: vi.fn(),
  mockTransaction: vi.fn(),
}));

vi.mock('@/db', () => {
  const txMock = {
    query: {
      batchMemberships: { findFirst: mockFindFirstBatchMembership },
      paceGroupMemberships: { findFirst: mockFindFirstPaceGroupMembership },
      paceGroups: { findFirst: mockFindFirstPaceGroup },
    },
    select: mockSelect,
    selectDistinct: mockSelectDistinct,
    insert: mockInsert,
  };

  mockTransaction.mockImplementation(
    async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock),
  );

  return {
    db: {
      ...txMock,
      transaction: mockTransaction,
    },
  };
});

import {
  ReflectionError,
  createReflectionForProfile,
  listMemberEligibleBooks,
  listMemberReflectionBookOptions,
  listMemberReflections,
} from '@/lib/services/reflections';

const PROFILE_ID = '11111111-1111-4111-8111-111111111111';
const BATCH_ID = '22222222-2222-4222-8222-222222222222';
const PACE_GROUP_ID = '33333333-3333-4333-8333-333333333333';
const GROUP_MEMBERSHIP_ID = '44444444-4444-4444-8444-444444444444';
const ACTIVE_SLOT_ID = '55555555-5555-4555-8555-555555555555';
const PAST_SLOT_ID = '66666666-6666-4666-8666-666666666666';
const ACTIVE_BOOK_ID = '77777777-7777-4777-8777-777777777777';
const PAST_BOOK_ID = '88888888-8888-4888-8888-888888888888';
const OTHER_BATCH_BOOK_ID = '99999999-9999-4999-8999-999999999999';

function mockSelectChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const methods = [
    'from',
    'innerJoin',
    'leftJoin',
    'where',
    'orderBy',
    'limit',
    'offset',
  ];
  for (const method of methods) {
    chain[method] = vi.fn(() => chain);
  }
  chain.then = (resolve: (value: unknown) => void) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

describe('reflections service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindFirstBatchMembership.mockResolvedValue({
      id: 'bm-1',
      profileId: PROFILE_ID,
      batchId: BATCH_ID,
      status: 'active',
    });
    mockFindFirstPaceGroupMembership.mockResolvedValue({
      id: GROUP_MEMBERSHIP_ID,
      profileId: PROFILE_ID,
      batchId: BATCH_ID,
      paceGroupId: PACE_GROUP_ID,
      status: 'active',
    });
    mockFindFirstPaceGroup.mockResolvedValue({
      id: PACE_GROUP_ID,
      batchId: BATCH_ID,
      archived: false,
      activeCatalogSlotId: ACTIVE_SLOT_ID,
    });
  });

  describe('listMemberEligibleBooks (Option B)', () => {
    it('returns active slot book and previously published pace-group books, honoring member_slot_editions', async () => {
      // 1. Published tasks query -> PAST_SLOT_ID
      // 2. Books + catalogSlots query -> ACTIVE_BOOK_ID + PAST_BOOK_ID + alternate edition
      // 3. memberSlotEditions query -> override for ACTIVE_SLOT_ID
      mockSelect
        .mockReturnValueOnce(mockSelectChain([{ catalogSlotId: PAST_SLOT_ID }]))
        .mockReturnValueOnce(
          mockSelectChain([
            {
              id: PAST_BOOK_ID,
              title: 'Purification of the Heart',
              author: 'Hamza Yusuf',
              coverUrl: null,
              catalogSlotId: PAST_SLOT_ID,
              sequenceOrder: 1,
            },
            {
              id: ACTIVE_BOOK_ID,
              title: 'The Sealed Nectar',
              author: 'Mubarakpuri',
              coverUrl: null,
              catalogSlotId: ACTIVE_SLOT_ID,
              sequenceOrder: 2,
            },
          ]),
        )
        .mockReturnValueOnce(
          mockSelectChain([
            {
              catalogSlotId: ACTIVE_SLOT_ID,
              bookId: ACTIVE_BOOK_ID,
            },
          ]),
        );

      const books = await listMemberEligibleBooks(PROFILE_ID);

      expect(books).toHaveLength(2);
      expect(books[0]).toMatchObject({
        id: PAST_BOOK_ID,
        isCurrent: false,
        sequenceOrder: 1,
      });
      expect(books[1]).toMatchObject({
        id: ACTIVE_BOOK_ID,
        isCurrent: true,
        sequenceOrder: 2,
      });
    });

    it('throws NO_ACTIVE_BATCH when member has no active batch membership (including grace)', async () => {
      mockFindFirstBatchMembership.mockResolvedValue(null);

      await expect(listMemberEligibleBooks(PROFILE_ID)).rejects.toThrow(
        ReflectionError,
      );
      await expect(listMemberEligibleBooks(PROFILE_ID)).rejects.toMatchObject({
        code: 'NO_ACTIVE_BATCH',
      });
    });

    it('throws NO_ACTIVE_PACE_GROUP when member is awaiting placement', async () => {
      mockFindFirstPaceGroupMembership.mockResolvedValue(null);

      await expect(listMemberEligibleBooks(PROFILE_ID)).rejects.toMatchObject({
        code: 'NO_ACTIVE_PACE_GROUP',
      });
    });
  });

  describe('createReflectionForProfile', () => {
    it('creates an in_app reflection inside a transaction with forced source, null attendanceNumber, and null telegram fields', async () => {
      mockSelect
        .mockReturnValueOnce(mockSelectChain([{ catalogSlotId: PAST_SLOT_ID }]))
        .mockReturnValueOnce(
          mockSelectChain([
            {
              id: ACTIVE_BOOK_ID,
              title: 'The Sealed Nectar',
              author: 'Mubarakpuri',
              coverUrl: null,
              catalogSlotId: ACTIVE_SLOT_ID,
              sequenceOrder: 2,
            },
          ]),
        )
        .mockReturnValueOnce(mockSelectChain([]));

      let insertedValues: Record<string, unknown> | undefined;
      mockInsert.mockReturnValue({
        values: vi.fn((vals: Record<string, unknown>) => {
          insertedValues = vals;
          return {
            returning: vi.fn().mockResolvedValue([
              {
                id: 'refl-1',
                ...vals,
                createdAt: new Date('2026-12-21T10:00:00Z'),
                updatedAt: new Date('2026-12-21T10:00:00Z'),
              },
            ]),
          };
        }),
      });

      const created = await createReflectionForProfile(PROFILE_ID, {
        bookId: ACTIVE_BOOK_ID,
        title: 'Consistent effort',
        content: 'Small daily reading adds up.',
        visibility: 'private',
      });

      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(insertedValues).toMatchObject({
        profileId: PROFILE_ID,
        batchId: BATCH_ID,
        paceGroupId: PACE_GROUP_ID,
        bookId: ACTIVE_BOOK_ID,
        title: 'Consistent effort',
        content: 'Small daily reading adds up.',
        visibility: 'private',
        source: 'in_app',
        attendanceNumber: null,
        telegramChatId: null,
        telegramMessageId: null,
      });
      expect(created.id).toBe('refl-1');
    });

    it('rejects a book that does not belong to the member pace group curriculum', async () => {
      mockSelect
        .mockReturnValueOnce(mockSelectChain([]))
        .mockReturnValueOnce(
          mockSelectChain([
            {
              id: ACTIVE_BOOK_ID,
              title: 'The Sealed Nectar',
              author: 'Mubarakpuri',
              coverUrl: null,
              catalogSlotId: ACTIVE_SLOT_ID,
              sequenceOrder: 1,
            },
          ]),
        )
        .mockReturnValueOnce(mockSelectChain([]));

      await expect(
        createReflectionForProfile(PROFILE_ID, {
          bookId: OTHER_BATCH_BOOK_ID,
          title: 'Cross-batch attempt',
          content: 'Should not succeed',
          visibility: 'private',
        }),
      ).rejects.toMatchObject({
        code: 'BOOK_NOT_ELIGIBLE',
        field: 'bookId',
      });
      expect(mockInsert).not.toHaveBeenCalled();
    });
  });

  describe('listMemberReflections', () => {
    it('returns paginated reflections for the authenticated member only', async () => {
      const sampleRow = {
        id: 'refl-1',
        bookId: ACTIVE_BOOK_ID,
        bookTitle: 'The Sealed Nectar',
        bookAuthor: 'Mubarakpuri',
        paceGroupName: '10 pages/day',
        title: 'My note',
        content: 'Reflection body',
        visibility: 'private',
        source: 'in_app',
        postedAt: new Date('2026-12-21T10:00:00Z'),
        createdAt: new Date('2026-12-21T10:00:00Z'),
      };

      mockSelect
        .mockReturnValueOnce(mockSelectChain([sampleRow]))
        .mockReturnValueOnce(mockSelectChain([{ totalCount: 1 }]));

      const result = await listMemberReflections(PROFILE_ID, {
        visibility: 'all',
        page: 1,
        limit: 20,
      });

      expect(result.items).toEqual([sampleRow]);
      expect(result.totalCount).toBe(1);
      expect(result.totalPages).toBe(1);
      expect(result.hasMore).toBe(false);
    });
  });

  describe('listMemberReflectionBookOptions', () => {
    it('uses selectDistinct scoped by profileId so multiple reflections for the same book produce one option ordered by title', async () => {
      const options = [
        { id: PAST_BOOK_ID, title: 'Purification of the Heart' },
        { id: ACTIVE_BOOK_ID, title: 'The Sealed Nectar' },
      ];
      const chain = mockSelectChain(options);
      mockSelectDistinct.mockReturnValueOnce(chain);

      const result = await listMemberReflectionBookOptions(PROFILE_ID);

      expect(mockSelectDistinct).toHaveBeenCalledTimes(1);
      expect(chain.where).toHaveBeenCalledTimes(1);
      expect(chain.orderBy).toHaveBeenCalledTimes(1);
      expect(result).toEqual(options);
    });

    it('never includes books from another profile when scoped to the target profileId', async () => {
      const otherProfileId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      const rows = [
        {
          profileId: PROFILE_ID,
          bookId: ACTIVE_BOOK_ID,
          title: 'The Sealed Nectar',
        },
        {
          profileId: otherProfileId,
          bookId: OTHER_BATCH_BOOK_ID,
          title: 'Other Member Book',
        },
      ];

      // Simulate DB filtering by profileId and returning distinct books
      const whereCalls: unknown[] = [];
      const chain: Record<string, unknown> = {
        from: vi.fn(() => chain),
        innerJoin: vi.fn(() => chain),
        where: vi.fn((predicate: unknown) => {
          whereCalls.push(predicate);
          return chain;
        }),
        orderBy: vi.fn(() => chain),
        then: (resolve: (value: unknown) => void) =>
          Promise.resolve(
            rows
              .filter((r) => r.profileId === PROFILE_ID)
              .map(({ bookId, title }) => ({ id: bookId, title })),
          ).then(resolve),
      };
      mockSelectDistinct.mockReturnValueOnce(chain);

      const result = await listMemberReflectionBookOptions(PROFILE_ID);

      const { eq } = await import('drizzle-orm');
      const { bookReflections } = await import('@/db/schema');
      expect(whereCalls).toHaveLength(1);
      expect(whereCalls[0]).toEqual(eq(bookReflections.profileId, PROFILE_ID));
      expect(result).toEqual([
        { id: ACTIVE_BOOK_ID, title: 'The Sealed Nectar' },
      ]);
      expect(result.some((b) => b.id === OTHER_BATCH_BOOK_ID)).toBe(false);
    });

    it('returns an empty list when the member has no reflections', async () => {
      mockSelectDistinct.mockReturnValueOnce(mockSelectChain([]));

      const result = await listMemberReflectionBookOptions(PROFILE_ID);

      expect(result).toEqual([]);
    });
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  mockResolveMemberActiveContext,
  mockSelect,
  mockFindFirstBook,
  mockFindFirstCatalogSlot,
} = vi.hoisted(() => ({
  mockResolveMemberActiveContext: vi.fn(),
  mockSelect: vi.fn(),
  mockFindFirstBook: vi.fn(),
  mockFindFirstCatalogSlot: vi.fn(),
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/services/progress/member-context', () => ({
  resolveMemberActiveContext: mockResolveMemberActiveContext,
}));

vi.mock('@/db', () => ({
  db: {
    select: mockSelect,
    query: {
      books: { findFirst: mockFindFirstBook },
      catalogSlots: { findFirst: mockFindFirstCatalogSlot },
    },
  },
}));

import {
  buildWeeklyGrid,
  calculateReadingStreaks,
  getMemberProgress,
} from '@/lib/services/progress/member-progress';
import {
  classifyBookShelfStatus,
  computeBookCompletionPercent,
  getMemberBookDetail,
  getMemberBookshelf,
} from '@/lib/services/progress/member-books';
import { getMemberGroupInfo } from '@/lib/services/progress/member-group';

function makeSelectChain(rows: unknown[]) {
  const result = Promise.resolve(rows);
  const chain = {
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnValue(result),
  };
  return chain;
}

const VALID_PROFILE_ID = '550e8400-e29b-41d4-a716-446655440001';
const VALID_BOOK_ID = '550e8400-e29b-41d4-a716-446655440010';
const ACTIVE_SLOT_ID = '550e8400-e29b-41d4-a716-446655440020';

const activeContext = {
  batch: {
    id: '550e8400-e29b-41d4-a716-446655440030',
    name: 'Batch 5',
    startDate: '2026-10-01',
    readingDays: [1, 2, 3, 4, 5, 6],
  },
  paceGroup: {
    id: '550e8400-e29b-41d4-a716-446655440040',
    name: 'Sakina 10',
    minPages: 10,
    maxPages: 10,
    activeCatalogSlotId: ACTIVE_SLOT_ID,
  },
  paceGroupMembership: {
    startDate: new Date('2026-10-02T00:00:00.000Z'),
  },
};

describe('calculateReadingStreaks', () => {
  it('returns zeroes when there are no published reading days', () => {
    expect(calculateReadingStreaks([], '2026-10-10')).toEqual({
      currentStreak: 0,
      longestStreak: 0,
      completedDays: 0,
      totalScheduledDays: 0,
      attendancePercent: 0,
    });
  });

  it('keeps streak intact across rest/break gaps (unscheduled calendar days)', () => {
    const result = calculateReadingStreaks(
      [
        { dateKey: '2026-10-05', completed: true },
        { dateKey: '2026-10-06', completed: true },
        // Oct 7 = rest day, Oct 8 = break day (absent from publishedDays)
        { dateKey: '2026-10-09', completed: true },
      ],
      '2026-10-09',
    );
    expect(result).toEqual({
      currentStreak: 3,
      longestStreak: 3,
      completedDays: 3,
      totalScheduledDays: 3,
      attendancePercent: 100,
    });
  });

  it('does not break current streak when today is still unmarked', () => {
    const result = calculateReadingStreaks(
      [
        { dateKey: '2026-10-07', completed: true },
        { dateKey: '2026-10-08', completed: true },
        { dateKey: '2026-10-09', completed: false },
      ],
      '2026-10-09',
    );
    expect(result.currentStreak).toBe(2);
    expect(result.longestStreak).toBe(2);
    expect(result.completedDays).toBe(2);
    expect(result.totalScheduledDays).toBe(3);
    expect(result.attendancePercent).toBe(67);
  });

  it('breaks current streak when a past day was missed', () => {
    const result = calculateReadingStreaks(
      [
        { dateKey: '2026-10-05', completed: true },
        { dateKey: '2026-10-06', completed: true },
        { dateKey: '2026-10-07', completed: true },
        { dateKey: '2026-10-08', completed: false },
        { dateKey: '2026-10-09', completed: true },
      ],
      '2026-10-09',
    );
    expect(result.currentStreak).toBe(1);
    expect(result.longestStreak).toBe(3);
    expect(result.completedDays).toBe(4);
    expect(result.totalScheduledDays).toBe(5);
    expect(result.attendancePercent).toBe(80);
  });

  it('returns currentStreak 0 when yesterday was missed and today is unmarked', () => {
    const result = calculateReadingStreaks(
      [
        { dateKey: '2026-10-07', completed: true },
        { dateKey: '2026-10-08', completed: false },
        { dateKey: '2026-10-09', completed: false },
      ],
      '2026-10-09',
    );
    expect(result.currentStreak).toBe(0);
    expect(result.longestStreak).toBe(1);
  });

  it('ignores future published dates and deduplicates identical date keys', () => {
    const result = calculateReadingStreaks(
      [
        { dateKey: '2026-10-08', completed: false },
        { dateKey: '2026-10-08', completed: true },
        { dateKey: '2026-10-12', completed: true },
      ],
      '2026-10-09',
    );
    expect(result.completedDays).toBe(1);
    expect(result.totalScheduledDays).toBe(1);
    expect(result.currentStreak).toBe(1);
  });
});

describe('buildWeeklyGrid', () => {
  it('builds a 7-day rolling window ending on todayKey with exact statuses', () => {
    const grid = buildWeeklyGrid({
      todayKey: '2026-10-10',
      publishedDays: [
        {
          dateKey: '2026-10-05',
          batchDayNumber: 1,
          startPage: 1,
          endPage: 10,
          completed: true,
        },
        {
          dateKey: '2026-10-06',
          batchDayNumber: 2,
          startPage: 11,
          endPage: 20,
          completed: false,
        },
        {
          dateKey: '2026-10-10',
          batchDayNumber: 3,
          startPage: 21,
          endPage: 30,
          completed: false,
        },
      ],
      breakRanges: [{ startDate: '2026-10-08', endDate: '2026-10-09' }],
    });

    expect(grid).toHaveLength(7);
    expect(grid.map((d) => d.dateKey)).toEqual([
      '2026-10-04',
      '2026-10-05',
      '2026-10-06',
      '2026-10-07',
      '2026-10-08',
      '2026-10-09',
      '2026-10-10',
    ]);
    expect(grid.map((d) => d.status)).toEqual([
      'rest',
      'done',
      'missed',
      'rest',
      'break',
      'break',
      'pending_today',
    ]);
  });
});

describe('bookshelf helpers', () => {
  it('classifies book shelf status from catalog slot sequence order', () => {
    expect(classifyBookShelfStatus(1, 2)).toBe('completed');
    expect(classifyBookShelfStatus(2, 2)).toBe('active');
    expect(classifyBookShelfStatus(3, 2)).toBe('upcoming');
    expect(classifyBookShelfStatus(1, null)).toBe('upcoming');
  });

  it('computes completion percentages safely', () => {
    expect(
      computeBookCompletionPercent({
        pagesRead: 50,
        totalPages: 200,
        completedTasks: 5,
        publishedTasks: 10,
      }),
    ).toBe(25);
    expect(
      computeBookCompletionPercent({
        pagesRead: 250,
        totalPages: 200,
        completedTasks: 10,
        publishedTasks: 10,
      }),
    ).toBe(100);
    expect(
      computeBookCompletionPercent({
        pagesRead: 0,
        totalPages: null,
        completedTasks: 3,
        publishedTasks: 6,
      }),
    ).toBe(50);
    expect(
      computeBookCompletionPercent({
        pagesRead: 0,
        totalPages: null,
        completedTasks: 0,
        publishedTasks: 0,
      }),
    ).toBeNull();
  });
});

describe('member services (DB boundary)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getMemberBookshelf returns not_placed when member lacks active context', async () => {
    mockResolveMemberActiveContext.mockResolvedValue(null);
    expect(await getMemberBookshelf(VALID_PROFILE_ID)).toEqual({
      kind: 'not_placed',
    });
  });

  it('getMemberBookshelf groups books into completed, active, and upcoming', async () => {
    mockResolveMemberActiveContext.mockResolvedValue(activeContext);
    mockSelect
      .mockReturnValueOnce(
        makeSelectChain([
          {
            id: 'book-1',
            catalogSlotId: 'slot-1',
            sequenceOrder: 1,
            title: 'Book One',
            author: 'Author A',
            coverUrl: null,
            summary: 'First book',
            pageCount: 100,
          },
          {
            id: 'book-2',
            catalogSlotId: ACTIVE_SLOT_ID,
            sequenceOrder: 2,
            title: 'Book Two',
            author: 'Author B',
            coverUrl: null,
            summary: 'Active book',
            pageCount: 200,
          },
          {
            id: 'book-3',
            catalogSlotId: 'slot-3',
            sequenceOrder: 3,
            title: 'Book Three',
            author: null,
            coverUrl: null,
            summary: null,
            pageCount: 150,
          },
        ]),
      )
      .mockReturnValueOnce(
        makeSelectChain([
          {
            catalogSlotId: 'slot-1',
            startPage: 1,
            endPage: 100,
            progressStatus: 'done',
          },
          {
            catalogSlotId: ACTIVE_SLOT_ID,
            startPage: 1,
            endPage: 10,
            progressStatus: 'done',
          },
          {
            catalogSlotId: ACTIVE_SLOT_ID,
            startPage: 11,
            endPage: 20,
            progressStatus: null,
          },
        ]),
      );

    const result = await getMemberBookshelf(VALID_PROFILE_ID, '2026-10-10');
    expect(result.kind).toBe('ready');
    if (result.kind !== 'ready') return;

    expect(result.completed).toHaveLength(1);
    expect(result.completed[0]?.percentComplete).toBe(100);
    expect(result.active?.id).toBe('book-2');
    expect(result.active?.pagesRead).toBe(10);
    expect(result.active?.percentComplete).toBe(5);
    expect(result.upcoming).toHaveLength(1);
    expect(result.upcoming[0]?.id).toBe('book-3');
  });

  it('getMemberBookDetail rejects invalid UUIDs without querying DB', async () => {
    const result = await getMemberBookDetail(VALID_PROFILE_ID, 'not-a-uuid');
    expect(result).toEqual({ kind: 'not_found' });
    expect(mockResolveMemberActiveContext).not.toHaveBeenCalled();
  });

  it('getMemberBookDetail returns not_found when book does not exist or is archived', async () => {
    mockResolveMemberActiveContext.mockResolvedValue(activeContext);
    mockSelect.mockReturnValueOnce(makeSelectChain([]));

    const result = await getMemberBookDetail(VALID_PROFILE_ID, VALID_BOOK_ID);
    expect(result).toEqual({ kind: 'not_found' });
  });

  it('getMemberBookDetail returns book metadata and reading tasks', async () => {
    mockResolveMemberActiveContext.mockResolvedValue(activeContext);
    mockSelect
      .mockReturnValueOnce(
        makeSelectChain([
          {
            id: VALID_BOOK_ID,
            catalogSlotId: ACTIVE_SLOT_ID,
            sequenceOrder: 2,
            title: 'The Sealed Nectar',
            author: 'Al-Mubarakpuri',
            coverUrl: null,
            summary: 'Biography of the Prophet.',
            pageCount: 200,
          },
        ]),
      )
      .mockReturnValueOnce(
        makeSelectChain([
          {
            taskId: 'task-2',
            batchDayNumber: 2,
            scheduledDate: '2026-10-02',
            startPage: 11,
            endPage: 20,
            progressStatus: null,
            completedAt: null,
          },
          {
            taskId: 'task-1',
            batchDayNumber: 1,
            scheduledDate: '2026-10-01',
            startPage: 1,
            endPage: 10,
            progressStatus: 'done',
            completedAt: new Date('2026-10-01T10:00:00Z'),
          },
        ]),
      );
    mockFindFirstCatalogSlot.mockResolvedValue({
      id: ACTIVE_SLOT_ID,
      sequenceOrder: 2,
    });

    const result = await getMemberBookDetail(
      VALID_PROFILE_ID,
      VALID_BOOK_ID,
      '2026-10-02',
    );
    expect(result.kind).toBe('ready');
    if (result.kind !== 'ready') return;

    expect(result.book.status).toBe('active');
    expect(result.book.pagesRead).toBe(10);
    expect(result.book.percentComplete).toBe(5);
    expect(result.tasks).toHaveLength(2);
    expect(result.tasks[0]?.isCompleted).toBe(false);
    expect(result.tasks[1]?.isCompleted).toBe(true);
  });

  it('getMemberProgress returns real DB-calculated streak, book progress, and weekly grid', async () => {
    mockResolveMemberActiveContext.mockResolvedValue(activeContext);
    mockFindFirstBook.mockResolvedValue({
      id: VALID_BOOK_ID,
      catalogSlotId: ACTIVE_SLOT_ID,
      title: 'The Sealed Nectar',
      author: 'Al-Mubarakpuri',
      pageCount: 100,
    });
    mockSelect
      .mockReturnValueOnce(
        makeSelectChain([
          {
            taskId: 'task-2',
            scheduledDate: '2026-10-10',
            batchDayNumber: 2,
            catalogSlotId: ACTIVE_SLOT_ID,
            startPage: 11,
            endPage: 20,
            progressStatus: 'done',
          },
          {
            taskId: 'task-1',
            scheduledDate: '2026-10-09',
            batchDayNumber: 1,
            catalogSlotId: ACTIVE_SLOT_ID,
            startPage: 1,
            endPage: 10,
            progressStatus: 'done',
          },
        ]),
      )
      .mockReturnValueOnce(makeSelectChain([]));

    const result = await getMemberProgress(VALID_PROFILE_ID, '2026-10-10');
    expect(result.kind).toBe('ready');
    if (result.kind !== 'ready') return;

    expect(result.streak.currentStreak).toBe(2);
    expect(result.streak.longestStreak).toBe(2);
    expect(result.streak.attendancePercent).toBe(100);
    expect(result.activeBook?.pagesRead).toBe(20);
    expect(result.activeBook?.remainingPages).toBe(80);
    expect(result.activeBook?.percentComplete).toBe(20);
    expect(result.weeklyGrid).toHaveLength(7);
    expect(result.recentLog).toHaveLength(2);
  });

  it('getMemberGroupInfo returns batch, pace group, active book, and assigned admin name', async () => {
    mockResolveMemberActiveContext.mockResolvedValue(activeContext);
    mockFindFirstBook.mockResolvedValue({
      id: VALID_BOOK_ID,
      title: 'The Sealed Nectar',
      author: 'Al-Mubarakpuri',
      coverUrl: null,
      pageCount: 320,
    });
    mockSelect.mockReturnValueOnce(
      makeSelectChain([{ firstName: 'Amina', fatherName: 'Hassan' }]),
    );

    const result = await getMemberGroupInfo(VALID_PROFILE_ID);
    expect(result.kind).toBe('ready');
    if (result.kind !== 'ready') return;

    expect(result.batchName).toBe('Batch 5');
    expect(result.paceGroupName).toBe('Sakina 10');
    expect(result.assignedAdminName).toBe('Amina Hassan');
    expect(result.activeBook?.title).toBe('The Sealed Nectar');
  });

  it('getMemberGroupInfo returns null assignedAdminName when unassigned', async () => {
    mockResolveMemberActiveContext.mockResolvedValue(activeContext);
    mockFindFirstBook.mockResolvedValue(null);
    mockSelect.mockReturnValueOnce(makeSelectChain([]));

    const result = await getMemberGroupInfo(VALID_PROFILE_ID);
    expect(result.kind).toBe('ready');
    if (result.kind !== 'ready') return;

    expect(result.assignedAdminName).toBeNull();
    expect(result.activeBook).toBeNull();
  });
});

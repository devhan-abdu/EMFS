import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCatalogAction } from '../actions/catalog';
import { getCatalog } from '../lib/services/catalog/get-catalog';

const mocks = vi.hoisted(() => ({ selectMock: vi.fn() }));
const { selectMock } = mocks;

vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({
  db: { select: mocks.selectMock, selectDistinct: mocks.selectMock },
}));

function mockCatalogQueries({
  stats,
  slots,
  stepCounts,
  activeReaders,
  books,
}: {
  stats: { totalBooks: number; totalSlots: number };
  slots: { id: string; sequenceOrder: number }[];
  stepCounts: {
    catalogSlotId: string;
    paceSize: number;
    count: number;
    completedSteps: number;
  }[];
  activeReaders: {
    catalogSlotId: string;
    batchName: string;
    paceGroupName: string;
    minPages: number;
    maxPages: number;
  }[];
  books: {
    id: string;
    catalogSlotId: string;
    title: string;
    author: string | null;
    coverUrl: string | null;
    summary: string | null;
    pageCount: number | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
}) {
  selectMock
    .mockReturnValueOnce({
      from: vi.fn(() => ({
        innerJoin: vi.fn(() => ({
          where: vi.fn(async () => [stats]),
        })),
      })),
    })
    .mockReturnValueOnce({
      from: vi.fn(() => ({
        innerJoin: vi.fn(() => ({
          where: vi.fn(() => ({
            orderBy: vi.fn(() => ({
              limit: vi.fn(() => ({
                offset: vi.fn(async () => slots),
              })),
            })),
          })),
        })),
      })),
    })
    .mockReturnValueOnce({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          groupBy: vi.fn(async () => stepCounts),
        })),
      })),
    })
    .mockReturnValueOnce({
      from: vi.fn(() => ({
        innerJoin: vi.fn(() => ({
          innerJoin: vi.fn(() => ({
            innerJoin: vi.fn(() => ({
              where: vi.fn(async () => activeReaders),
            })),
          })),
        })),
      })),
    })
    .mockReturnValueOnce({
      from: vi.fn(() => ({
        where: vi.fn(async () => books),
      })),
    });
}

const book = (
  id: string,
  catalogSlotId: string,
  title: string,
  date: string,
) => ({
  id,
  catalogSlotId,
  title,
  author: null,
  coverUrl: null,
  summary: null,
  pageCount: 100,
  createdAt: new Date(date),
  updatedAt: new Date(date),
});

describe('getCatalog Service', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('handles an empty catalog gracefully', async () => {
    selectMock.mockReturnValueOnce({
      from: vi.fn(() => ({
        innerJoin: vi.fn(() => ({
          where: vi.fn(async () => [{ totalBooks: 0, totalSlots: 0 }]),
        })),
      })),
    });

    const result = await getCatalog({ page: 1, limit: 10 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.slots).toEqual([]);
      expect(result.data.books).toEqual([]);
      expect(result.data.pagination).toEqual({
        page: 1,
        limit: 10,
        pageSize: 10,
        totalSlots: 0,
        totalBooks: 0,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      });
    }
  });

  it('returns one book per slot with curriculum task counts', async () => {
    mockCatalogQueries({
      stats: { totalBooks: 2, totalSlots: 2 },
      slots: [
        { id: 'slot-1', sequenceOrder: 1 },
        { id: 'slot-2', sequenceOrder: 2 },
      ],
      stepCounts: [
        {
          catalogSlotId: 'slot-1',
          paceSize: 5,
          count: 22,
          completedSteps: 20,
        },
        {
          catalogSlotId: 'slot-1',
          paceSize: 10,
          count: 7,
          completedSteps: 7,
        },
        {
          catalogSlotId: 'slot-1',
          paceSize: 20,
          count: 2,
          completedSteps: 2,
        },
        {
          catalogSlotId: 'slot-1',
          paceSize: 40,
          count: 1,
          completedSteps: 1,
        },
        {
          catalogSlotId: 'slot-2',
          paceSize: 10,
          count: 1,
          completedSteps: 1,
        },
      ],
      activeReaders: [
        {
          catalogSlotId: 'slot-1',
          batchName: 'Batch 1',
          paceGroupName: '10 pages/day',
          minPages: 10,
          maxPages: 10,
        },
      ],
      books: [
        book('b1', 'slot-1', 'Atomic Habits', '2026-01-01'),
        book('b2', 'slot-2', 'Deep Work', '2026-01-02'),
      ],
    });

    const result = await getCatalog({ page: 1, limit: 2 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.pagination.totalBooks).toBe(2);
      expect(result.data.slots).toEqual([
        {
          slot: 1,
          book: expect.objectContaining({
            id: 'b1',
            title: 'Atomic Habits',
            sequenceOrder: 1,
            tasksCount: 32,
            paceReadiness: [
              {
                paceSize: 5,
                completedSteps: 20,
                expectedSteps: 20,
                percent: 100,
              },
              {
                paceSize: 10,
                completedSteps: 7,
                expectedSteps: 10,
                percent: 70,
              },
              {
                paceSize: 20,
                completedSteps: 2,
                expectedSteps: 5,
                percent: 40,
              },
              {
                paceSize: 40,
                completedSteps: 1,
                expectedSteps: 3,
                percent: 33,
              },
            ],
            currentReaders: [
              {
                batchName: 'Batch 1',
                paceGroupName: '10 pages/day',
                minPages: 10,
                maxPages: 10,
              },
            ],
          }),
        },
        {
          slot: 2,
          book: expect.objectContaining({
            id: 'b2',
            title: 'Deep Work',
            sequenceOrder: 2,
            tasksCount: 1,
            paceReadiness: [
              {
                paceSize: 5,
                completedSteps: 0,
                expectedSteps: 20,
                percent: 0,
              },
              {
                paceSize: 10,
                completedSteps: 1,
                expectedSteps: 10,
                percent: 10,
              },
              {
                paceSize: 20,
                completedSteps: 0,
                expectedSteps: 5,
                percent: 0,
              },
              {
                paceSize: 40,
                completedSteps: 0,
                expectedSteps: 3,
                percent: 0,
              },
            ],
            currentReaders: [],
          }),
        },
      ]);
      expect(result.data.books).toHaveLength(2);
    }
  });

  it('calculates pagination using catalog slots as the reading order', async () => {
    mockCatalogQueries({
      stats: { totalBooks: 5, totalSlots: 5 },
      slots: [
        { id: 'slot-3', sequenceOrder: 3 },
        { id: 'slot-4', sequenceOrder: 4 },
      ],
      stepCounts: [],
      activeReaders: [],
      books: [
        book('b3', 'slot-3', 'Book 3', '2026-01-03'),
        book('b4', 'slot-4', 'Book 4', '2026-01-04'),
      ],
    });

    const result = await getCatalog({ page: 2, limit: 2 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.pagination).toEqual({
        page: 2,
        limit: 2,
        pageSize: 2,
        totalSlots: 5,
        totalBooks: 5,
        totalPages: 3,
        hasNextPage: true,
        hasPrevPage: true,
      });
    }
  });

  it('does not claim readiness when the book page count is unknown', async () => {
    mockCatalogQueries({
      stats: { totalBooks: 1, totalSlots: 1 },
      slots: [{ id: 'slot-1', sequenceOrder: 1 }],
      stepCounts: [
        {
          catalogSlotId: 'slot-1',
          paceSize: 5,
          count: 2,
          completedSteps: 2,
        },
      ],
      activeReaders: [],
      books: [
        {
          ...book('b1', 'slot-1', 'Book without pages', '2026-01-01'),
          pageCount: null,
        },
      ],
    });

    const result = await getCatalog({ page: 1, limit: 1 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.slots[0]?.book.paceReadiness).toEqual([
        {
          paceSize: 5,
          completedSteps: 2,
          expectedSteps: null,
          percent: null,
        },
        {
          paceSize: 10,
          completedSteps: 0,
          expectedSteps: null,
          percent: null,
        },
        {
          paceSize: 20,
          completedSteps: 0,
          expectedSteps: null,
          percent: null,
        },
        {
          paceSize: 40,
          completedSteps: 0,
          expectedSteps: null,
          percent: null,
        },
      ]);
    }
  });
});

describe('getCatalogAction Server Action', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('delegates to getCatalog cleanly', async () => {
    selectMock.mockReturnValueOnce({
      from: vi.fn(() => ({
        innerJoin: vi.fn(() => ({
          where: vi.fn(async () => [{ totalBooks: 0, totalSlots: 0 }]),
        })),
      })),
    });

    const result = await getCatalogAction({ page: 1, limit: 10 });
    expect(result.ok).toBe(true);
  });
});

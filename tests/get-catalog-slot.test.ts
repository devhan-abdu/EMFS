import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCatalogSlot } from '@/lib/services/catalog/get-catalog-slot';

const mocks = vi.hoisted(() => ({ selectMock: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({
  db: { select: mocks.selectMock },
}));

describe('getCatalogSlot', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('returns book details and sanitized task bank steps', async () => {
    const slot = {
      id: 'slot-id',
      slot: 2,
      archived: false,
      bookId: 'book-id',
      title: 'Book title',
      author: 'Book author',
      coverUrl: null,
      pageCount: 240,
    };
    const steps = [
      {
        id: 'step-id',
        paceSize: 10,
        stepNumber: 1,
        version: 2,
        startPage: 1,
        endPage: 10,
        content: '<b>Read carefully</b><script>alert(1)</script>',
        imageUrl: null,
        sourceBatchName: 'Batch 1',
      },
    ];
    const paceGroupRanges = [
      { minPages: 15, maxPages: 20 },
      { minPages: 20, maxPages: 30 },
    ];

    mocks.selectMock
      .mockReturnValueOnce({
        from: vi.fn(() => ({
          innerJoin: vi.fn(() => ({
            where: vi.fn(() => ({
              limit: vi.fn(async () => [slot]),
            })),
          })),
        })),
      })
      .mockReturnValueOnce({
        from: vi.fn(() => ({
          where: vi.fn(() => ({
            orderBy: vi.fn(async () => paceGroupRanges),
          })),
        })),
      })
      .mockReturnValueOnce({
        from: vi.fn(() => ({
          leftJoin: vi.fn(() => ({
            where: vi.fn(() => ({
              orderBy: vi.fn(async () => steps),
            })),
          })),
        })),
      });

    await expect(getCatalogSlot('slot-id')).resolves.toEqual({
      id: 'slot-id',
      slot: 2,
      archived: false,
      book: {
        id: 'book-id',
        title: 'Book title',
        author: 'Book author',
        coverUrl: null,
        pageCount: 240,
      },
      paceOptions: [
        { paceSize: 10, label: '10 page' },
        { paceSize: 20, label: '15–20 pages' },
        { paceSize: 30, label: '20–30 pages' },
      ],
      steps: [
        {
          ...steps[0],
          previewHtml: '<b>Read carefully</b>',
        },
      ],
    });
  });

  it('returns null when the slot or its book does not exist', async () => {
    mocks.selectMock.mockReturnValueOnce({
      from: vi.fn(() => ({
        innerJoin: vi.fn(() => ({
          where: vi.fn(() => ({
            limit: vi.fn(async () => []),
          })),
        })),
      })),
    });

    await expect(getCatalogSlot('missing-slot')).resolves.toBeNull();
    expect(mocks.selectMock).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it } from 'vitest';

import { buildCatalogSequence } from '@/lib/curriculum/catalog-sequence';

describe('buildCatalogSequence', () => {
  it('projects each book completion using its pace group maximum', () => {
    const result = buildCatalogSequence({
      batch: {
        startDate: '2026-01-01',
        readingDays: [0, 1, 2, 3, 4, 5, 6],
      },
      groups: [
        {
          id: 'slow',
          name: '15–20 pages',
          minPages: 15,
          maxPages: 20,
        },
        {
          id: 'fast',
          name: '20–30 pages',
          minPages: 20,
          maxPages: 30,
        },
      ],
      slots: [
        { slot: 2, title: 'Second book', pageCount: 15 },
        { slot: 1, title: 'First book', pageCount: 50 },
      ],
    });

    expect(result).toEqual([
      {
        slot: 1,
        title: 'First book',
        pageCount: 50,
        completionDates: [
          { groupId: 'slow', date: '2026-01-03' },
          { groupId: 'fast', date: '2026-01-02' },
        ],
      },
      {
        slot: 2,
        title: 'Second book',
        pageCount: 15,
        completionDates: [
          { groupId: 'slow', date: '2026-01-04' },
          { groupId: 'fast', date: '2026-01-03' },
        ],
      },
    ]);
  });

  it('does not estimate books without a known page count or batch start date', () => {
    const result = buildCatalogSequence({
      batch: {
        startDate: '2026-01-01',
        readingDays: [1, 2, 3, 4, 5, 6],
      },
      groups: [{ id: 'group', name: '20 pages', minPages: 20, maxPages: 20 }],
      slots: [
        { slot: 1, title: 'Unknown length', pageCount: null },
        { slot: 2, title: 'Later book', pageCount: 50 },
      ],
    });

    expect(
      result.map(({ completionDates }) => completionDates[0]?.date ?? null),
    ).toEqual([null, null]);

    const withoutStartDate = buildCatalogSequence({
      batch: {
        startDate: null,
        readingDays: [1, 2, 3, 4, 5, 6],
      },
      groups: [{ id: 'group', name: '20 pages', minPages: 20, maxPages: 20 }],
      slots: [{ slot: 1, title: 'Known length', pageCount: 50 }],
    });

    expect(withoutStartDate[0]?.completionDates[0]?.date ?? null).toBeNull();
  });
});

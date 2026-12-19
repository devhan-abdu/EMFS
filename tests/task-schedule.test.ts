import { describe, expect, it } from 'vitest';

import { localMidnightAsUtc } from '@/lib/curriculum/task-schedule';

describe('localMidnightAsUtc', () => {
  it('converts Addis Ababa midnight to the matching UTC instant', () => {
    expect(localMidnightAsUtc('2026-09-21')).toEqual(
      new Date('2026-09-20T21:00:00.000Z'),
    );
  });

  it('uses the requested timezone when converting midnight', () => {
    expect(localMidnightAsUtc('2026-09-21', 'Asia/Kolkata')).toEqual(
      new Date('2026-09-20T18:30:00.000Z'),
    );
  });

  it.each(['2026-9-21', '2026-02-30', 'not-a-date'])(
    'rejects invalid date key %s',
    (dateKey) => {
      expect(() => localMidnightAsUtc(dateKey)).toThrow();
    },
  );
});

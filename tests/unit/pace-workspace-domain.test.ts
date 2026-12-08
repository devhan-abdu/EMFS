import { describe, expect, it } from 'vitest';

import {
  currentReadingStreak,
  hasFullWeekReadMark,
  reflectionAttendance,
} from '@/lib/curriculum/member-activity';
import {
  bankKey,
  isPioneerTask,
  nextRange,
  resolveTaskSource,
} from '@/lib/curriculum/task-engine';
import {
  canPublish,
  PACE_WORKSPACE_TABS,
} from '@/lib/curriculum/workspace-rules';

describe('pace workspace task rules', () => {
  it('calculates one-based page ranges and clamps the final range', () => {
    expect(nextRange(0, 10, 20, 23)).toEqual({ startPage: 1, endPage: 10 });
    expect(nextRange(20, 10, 20, 23)).toEqual({ startPage: 21, endPage: 23 });
    expect(nextRange(23, 10, 20, 23)).toBeNull();
    expect(() => nextRange(-1, 10, 20, 23)).toThrow(RangeError);
  });

  it('uses the bank identity to choose follower or pioneer resolution', () => {
    const identity = { bookId: 'book-1', pace: 10, step: 2 };
    const template = {
      ...identity,
      content: 'A shared reading task',
      range: { startPage: 11, endPage: 20 },
    };

    expect(bankKey(identity.bookId, identity.pace, identity.step)).toBe(
      'book-1:10:2',
    );
    expect(resolveTaskSource(identity, template)).toEqual({
      mode: 'follower',
      bankKey: 'book-1:10:2',
      template,
    });
    expect(isPioneerTask(identity, null)).toBe(true);
    expect(
      isPioneerTask(identity, {
        ...template,
        step: 3,
      }),
    ).toBe(true);
  });
});

describe('pace workspace member activity rules', () => {
  it('calculates attendance only from completed weeks with submitted reflections', () => {
    const weeks = [
      { weekStart: '2026-10-05', weekEnd: '2026-10-11' },
      { weekStart: '2026-10-12', weekEnd: '2026-10-18' },
      { weekStart: '2026-10-19', weekEnd: '2026-10-25' },
    ];
    const reflections = [
      { memberId: 'member-1', weekStart: '2026-10-05' },
      { memberId: 'member-1', weekStart: '2026-10-05' },
      {
        memberId: 'member-1',
        weekStart: '2026-10-12',
        status: 'pending' as const,
      },
      {
        memberId: 'member-1',
        weekStart: '2026-10-19',
        status: 'rejected' as const,
      },
      { memberId: 'member-2', weekStart: '2026-10-12' },
    ];

    expect(
      reflectionAttendance('member-1', weeks, reflections, '2026-10-20'),
    ).toEqual({ present: 1, possible: 2, percent: 50 });
  });

  it('counts completed scheduled reading days as a streak and bonus, not attendance', () => {
    const week = [
      '2026-10-05',
      '2026-10-06',
      '2026-10-07',
      '2026-10-08',
      '2026-10-09',
    ];
    const completed = week.slice(0, 4);

    expect(currentReadingStreak(week, completed, '2026-10-08')).toBe(4);
    expect(hasFullWeekReadMark(week, completed, '2026-10-08')).toBe(false);
    expect(hasFullWeekReadMark(week, week, '2026-10-09')).toBe(true);
    expect(reflectionAttendance('member-1', [], [], '2026-10-09')).toEqual({
      present: 0,
      possible: 0,
      percent: 0,
    });
  });
});

describe('pace workspace permissions and navigation', () => {
  it('limits publishing by role without a separate assignment duty', () => {
    expect(canPublish('pace_admin')).toBe(true);
    expect(canPublish('batch_admin')).toBe(false);
    expect(canPublish('super_admin')).toBe(true);
  });

  it('shows the same pace workspace tabs regardless of duty assignments', () => {
    expect(PACE_WORKSPACE_TABS).toEqual([
      { id: 'overview', label: 'Overview' },
      { id: 'daily-tasks', label: 'Daily Tasks' },
      { id: 'members', label: 'Members' },
      { id: 'attendance', label: 'Attendance' },
      { id: 'progress', label: 'Progress' },
    ]);
  });
});

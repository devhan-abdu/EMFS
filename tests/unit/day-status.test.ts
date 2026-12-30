import { describe, expect, it } from 'vitest';

import {
  buildDefaultAttendanceReminderHtml,
  describePublishBlockReason,
  evaluateScheduleDay,
  weekdayForDateKey,
} from '@/lib/curriculum/day-status';

describe('weekdayForDateKey', () => {
  it('returns 0 for Sunday and 6 for Saturday', () => {
    expect(weekdayForDateKey('2026-12-20')).toBe(0); // Sunday
    expect(weekdayForDateKey('2026-12-21')).toBe(1); // Monday
    expect(weekdayForDateKey('2026-12-26')).toBe(6); // Saturday
  });
});

describe('evaluateScheduleDay', () => {
  it('allows preparing and publishing on a normal reading day', () => {
    const status = evaluateScheduleDay({
      dateKey: '2026-12-21', // Monday = 1
      readingDays: [1, 2, 3, 4, 5, 6],
      attendanceDay: 0,
      activeBreak: null,
      lastPublishedEndPage: 10,
      pageCount: 100,
    });
    expect(status.blockReason).toBeNull();
    expect(status.canPrepareTask).toBe(true);
    expect(status.canPublishTask).toBe(true);
    expect(status.canSendAttendanceReminder).toBe(false);
    expect(describePublishBlockReason(status)).toBeNull();
  });

  it('blocks publishing and reminders on a break day', () => {
    const status = evaluateScheduleDay({
      dateKey: '2026-12-20', // Sunday = attendance day
      readingDays: [1, 2, 3, 4, 5, 6],
      attendanceDay: 0,
      activeBreak: {
        title: 'Holiday',
        startDate: '2026-12-20',
        endDate: '2026-12-22',
      },
      lastPublishedEndPage: 10,
      pageCount: 100,
    });
    expect(status.blockReason).toBe('break_day');
    expect(status.canPrepareTask).toBe(false);
    expect(status.canPublishTask).toBe(false);
    expect(status.canSendAttendanceReminder).toBe(false);
    expect(describePublishBlockReason(status)).toContain('Holiday');
  });

  it('flags attendance day and enables sending attendance reminder', () => {
    const status = evaluateScheduleDay({
      dateKey: '2026-12-20', // Sunday = 0
      readingDays: [1, 2, 3, 4, 5, 6],
      attendanceDay: 0,
      activeBreak: null,
      lastPublishedEndPage: 10,
      pageCount: 100,
    });
    expect(status.blockReason).toBe('attendance_day');
    expect(status.isAttendanceDay).toBe(true);
    expect(status.canPublishTask).toBe(false);
    expect(status.canSendAttendanceReminder).toBe(true);
  });

  it('flags non-reading rest day', () => {
    const status = evaluateScheduleDay({
      dateKey: '2026-12-26', // Saturday = 6
      readingDays: [1, 2, 3, 4, 5],
      attendanceDay: 0,
      activeBreak: null,
      lastPublishedEndPage: 10,
      pageCount: 100,
    });
    expect(status.blockReason).toBe('non_reading_day');
    expect(status.isReadingDay).toBe(false);
    expect(status.canPublishTask).toBe(false);
    expect(status.canSendAttendanceReminder).toBe(false);
  });

  it('allows attendance on attendance day even when the book is completed', () => {
    const status = evaluateScheduleDay({
      dateKey: '2026-12-20',
      readingDays: [1, 2, 3, 4, 5, 6],
      attendanceDay: 0,
      activeBreak: null,
      lastPublishedEndPage: 100,
      pageCount: 100,
    });
    expect(status.dayKind).toBe('attendance');
    expect(status.blockReason).toBe('attendance_day');
    expect(status.isBookCompleted).toBe(true);
    expect(status.canPublishTask).toBe(false);
    expect(status.canSendAttendanceReminder).toBe(true);
  });

  it('blocks reading tasks with book_completed on a reading day', () => {
    const status = evaluateScheduleDay({
      dateKey: '2026-12-21',
      readingDays: [1, 2, 3, 4, 5, 6],
      attendanceDay: 0,
      activeBreak: null,
      lastPublishedEndPage: 100,
      pageCount: 100,
    });
    expect(status.dayKind).toBe('reading');
    expect(status.blockReason).toBe('book_completed');
    expect(status.isBookCompleted).toBe(true);
    expect(status.canPublishTask).toBe(false);
    expect(status.canSendAttendanceReminder).toBe(false);
  });
});

describe('buildDefaultAttendanceReminderHtml', () => {
  it('escapes HTML characters and includes week number', () => {
    const html = buildDefaultAttendanceReminderHtml({
      groupName: 'Fast <Group>',
      bookTitle: 'Book & Title',
      attendanceNumber: 3,
    });
    expect(html).toContain('Week 3 Attendance &amp; Reflection');
    expect(html).toContain('Fast &lt;Group&gt;');
    expect(html).toContain('Book &amp; Title');
  });
});

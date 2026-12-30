export type WeekdayNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** What kind of day it is, from the calendar only. Book progress is separate. */
export type PaceDayKind = 'break' | 'attendance' | 'reading' | 'rest';

export type ScheduleDayBlockReason =
  'break_day' | 'attendance_day' | 'non_reading_day' | 'book_completed';

export type ActiveBreakInfo = {
  title: string;
  startDate: string;
  endDate: string;
};

export type ScheduleDayStatus = {
  dateKey: string;
  weekday: WeekdayNumber;
  dayKind: PaceDayKind;
  isBreakDay: boolean;
  breakTitle: string | null;
  breakEndDate: string | null;
  isAttendanceDay: boolean;
  isReadingDay: boolean;
  isBookCompleted: boolean;
  canPrepareTask: boolean;
  canPublishTask: boolean;
  canSendAttendanceReminder: boolean;
  blockReason: ScheduleDayBlockReason | null;
};

export function weekdayForDateKey(dateKey: string): WeekdayNumber {
  return new Date(
    `${dateKey.slice(0, 10)}T00:00:00Z`,
  ).getUTCDay() as WeekdayNumber;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const d = new Date(`${dateKey.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Attendance and reading days never overlap,
 */
export function resolveDayKind(params: {
  weekday: WeekdayNumber;
  readingDays: readonly number[];
  attendanceDay: number;
  isBreakDay: boolean;
}): PaceDayKind {
  if (params.isBreakDay) return 'break';
  if (params.weekday === params.attendanceDay) return 'attendance';
  if (params.readingDays.includes(params.weekday)) return 'reading';
  return 'rest';
}

export function evaluateScheduleDay(params: {
  dateKey: string;
  readingDays: readonly number[];
  attendanceDay: number;
  activeBreak: ActiveBreakInfo | null;
  lastPublishedEndPage: number;
  pageCount: number | null;
}): ScheduleDayStatus {
  const dateKey = params.dateKey.slice(0, 10);
  const weekday = weekdayForDateKey(dateKey);
  const isBreakDay = params.activeBreak !== null;
  const dayKind = resolveDayKind({
    weekday,
    readingDays: params.readingDays,
    attendanceDay: params.attendanceDay,
    isBreakDay,
  });
  const isBookCompleted =
    params.pageCount !== null &&
    params.pageCount > 0 &&
    params.lastPublishedEndPage >= params.pageCount;

  const blockReason: ScheduleDayBlockReason | null =
    dayKind === 'break'
      ? 'break_day'
      : dayKind === 'attendance'
        ? 'attendance_day'
        : dayKind === 'rest'
          ? 'non_reading_day'
          : isBookCompleted
            ? 'book_completed'
            : null;

  return {
    dateKey,
    weekday,
    dayKind,
    isBreakDay,
    breakTitle: params.activeBreak?.title ?? null,
    breakEndDate: params.activeBreak?.endDate ?? null,
    isAttendanceDay: dayKind === 'attendance',
    isReadingDay: dayKind === 'reading',
    isBookCompleted,
    canPrepareTask: blockReason === null,
    canPublishTask: blockReason === null,
    canSendAttendanceReminder: dayKind === 'attendance',
    blockReason,
  };
}

export function findNextScheduledDay(params: {
  fromDateKey: string;
  readingDays: readonly number[];
  attendanceDay: number;
  breaks: readonly ActiveBreakInfo[];
  maxLookaheadDays?: number;
}): { dateKey: string; kind: 'reading' | 'attendance' } | null {
  const limit = params.maxLookaheadDays ?? 90;
  for (let i = 1; i <= limit; i += 1) {
    const dateKey = addDaysToDateKey(params.fromDateKey, i);
    const inBreak = params.breaks.some(
      (b) => b.startDate <= dateKey && b.endDate >= dateKey,
    );
    const kind = resolveDayKind({
      weekday: weekdayForDateKey(dateKey),
      readingDays: params.readingDays,
      attendanceDay: params.attendanceDay,
      isBreakDay: inBreak,
    });
    if (kind === 'reading' || kind === 'attendance') return { dateKey, kind };
  }
  return null;
}

export function describePublishBlockReason(
  status: ScheduleDayStatus,
): string | null {
  switch (status.blockReason) {
    case 'break_day':
      return status.breakTitle
        ? `Cannot publish on a break day (${status.breakTitle}).`
        : 'Cannot publish on a break day.';
    case 'attendance_day':
      return 'Today is the weekly attendance day. Post the attendance reminder instead of a reading task.';
    case 'non_reading_day':
      return 'Cannot publish a reading task on a non-reading day.';
    case 'book_completed':
      return 'This book is already completed. All pages have been published.';
    default:
      return null;
  }
}

export function buildDefaultAttendanceReminderHtml(params: {
  groupName: string;
  bookTitle: string;
  attendanceNumber: number;
}): string {
  const escape = (v: string) =>
    v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return `<p><strong>Week ${params.attendanceNumber} Attendance &amp; Reflection</strong></p><p>Today is attendance day for <strong>${escape(params.groupName)}</strong> (${escape(params.bookTitle)}). Please share your weekly reflection by tapping the button below.</p>`;
}

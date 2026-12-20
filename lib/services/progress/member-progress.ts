import 'server-only';

import { and, asc, desc, eq, gte, isNull, lte, or } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchBreaks,
  batchDailyTasks,
  books,
  curriculumSteps,
  dailyProgress,
} from '@/db/schema';
import {
  addCalendarDays,
  productDateKey,
  toDateKey,
} from '@/lib/curriculum/schedule';
import type { DateKey } from '@/lib/curriculum/types';
import { resolveMemberActiveContext } from '@/lib/services/progress/member-context';

export const MAX_PROGRESS_TASK_ROWS = 365;
export const RECENT_LOG_LIMIT = 14;
export const WEEKLY_GRID_DAYS = 7;

export type ScheduledDayProgress = {
  dateKey: DateKey;
  batchDayNumber: number;
  startPage: number;
  endPage: number;
  completed: boolean;
};

export type WeeklyDayStatus =
  'done' | 'missed' | 'pending_today' | 'break' | 'rest';

export type WeeklyDayEntry = {
  dateKey: DateKey;
  weekdayShort: string;
  dayOfMonth: string;
  status: WeeklyDayStatus;
  batchDayNumber: number | null;
  startPage: number | null;
  endPage: number | null;
};

export type ReadingLogEntry = {
  taskId: string;
  dateKey: DateKey;
  batchDayNumber: number;
  startPage: number;
  endPage: number;
  status: 'done' | 'missed' | 'pending_today';
};

export type StreakSummary = {
  currentStreak: number;
  longestStreak: number;
  completedDays: number;
  totalScheduledDays: number;
  attendancePercent: number;
};

export type ActiveBookProgress = {
  id: string;
  title: string;
  author: string | null;
  pagesRead: number;
  totalPages: number | null;
  remainingPages: number | null;
  percentComplete: number | null;
};

export type MemberProgressResult =
  | { kind: 'not_placed' }
  | {
      kind: 'ready';
      batchName: string;
      paceGroupName: string;
      paceGroupMinPages: number;
      paceGroupMaxPages: number;
      todayKey: DateKey;
      streak: StreakSummary;
      activeBook: ActiveBookProgress | null;
      weeklyGrid: WeeklyDayEntry[];
      recentLog: ReadingLogEntry[];
    };

const weekdayFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  timeZone: 'UTC',
});

function formatWeekdayShort(dateKey: DateKey): string {
  const [year, month, day] = dateKey.slice(0, 10).split('-').map(Number);
  return weekdayFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

function formatDayOfMonth(dateKey: DateKey): string {
  return String(Number(dateKey.slice(8, 10)));
}

/**
 * Computes current streak, longest streak, and completion counts over published
 * scheduled reading days up to todayKey. Rest days and breaks are absent from
 * publishedDays, so they naturally remain neutral and never break a streak.
 * If today has a published task that is not yet marked done, today does not
 * break the streak yet.
 */
export function calculateReadingStreaks(
  publishedDays: Array<{ dateKey: DateKey; completed: boolean }>,
  todayKey: DateKey,
): StreakSummary {
  const byDate = new Map<DateKey, boolean>();
  for (const day of publishedDays) {
    const key = toDateKey(day.dateKey);
    if (key > todayKey) continue;
    byDate.set(key, Boolean(byDate.get(key) || day.completed));
  }

  const orderedDates = Array.from(byDate.keys()).sort();
  if (orderedDates.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      completedDays: 0,
      totalScheduledDays: 0,
      attendancePercent: 0,
    };
  }

  let completedDays = 0;
  let longestStreak = 0;
  let running = 0;

  for (const dateKey of orderedDates) {
    if (byDate.get(dateKey)) {
      completedDays += 1;
      running += 1;
      if (running > longestStreak) {
        longestStreak = running;
      }
    } else {
      running = 0;
    }
  }

  let currentStreak = 0;
  for (let i = orderedDates.length - 1; i >= 0; i -= 1) {
    const dateKey = orderedDates[i]!;
    const completed = Boolean(byDate.get(dateKey));
    if (completed) {
      currentStreak += 1;
    } else if (dateKey === todayKey && i === orderedDates.length - 1) {
      // Today isn't over yet; an unmarked task today does not break yesterday's streak.
      continue;
    } else {
      break;
    }
  }

  const totalScheduledDays = orderedDates.length;
  const attendancePercent = Math.round(
    (completedDays / totalScheduledDays) * 100,
  );

  return {
    currentStreak,
    longestStreak,
    completedDays,
    totalScheduledDays,
    attendancePercent,
  };
}

/**
 * Builds the 7-day rolling calendar grid ending on todayKey.
 */
export function buildWeeklyGrid(input: {
  todayKey: DateKey;
  publishedDays: ScheduledDayProgress[];
  breakRanges: Array<{ startDate: DateKey; endDate: DateKey }>;
}): WeeklyDayEntry[] {
  const dayMap = new Map<DateKey, ScheduledDayProgress>();
  for (const day of input.publishedDays) {
    dayMap.set(toDateKey(day.dateKey), day);
  }

  const grid: WeeklyDayEntry[] = [];
  for (let offset = -(WEEKLY_GRID_DAYS - 1); offset <= 0; offset += 1) {
    const dateKey = addCalendarDays(input.todayKey, offset);
    const task = dayMap.get(dateKey);
    const isBreak = input.breakRanges.some(
      (b) =>
        toDateKey(b.startDate) <= dateKey && dateKey <= toDateKey(b.endDate),
    );

    let status: WeeklyDayStatus;
    if (task) {
      if (task.completed) {
        status = 'done';
      } else if (dateKey === input.todayKey) {
        status = 'pending_today';
      } else {
        status = 'missed';
      }
    } else if (isBreak) {
      status = 'break';
    } else {
      status = 'rest';
    }

    grid.push({
      dateKey,
      weekdayShort: formatWeekdayShort(dateKey),
      dayOfMonth: formatDayOfMonth(dateKey),
      status,
      batchDayNumber: task?.batchDayNumber ?? null,
      startPage: task?.startPage ?? null,
      endPage: task?.endPage ?? null,
    });
  }

  return grid;
}

export async function getMemberProgress(
  profileId: string,
  referenceDate?: Date | string,
): Promise<MemberProgressResult> {
  const context = await resolveMemberActiveContext(profileId);
  if (!context) {
    return { kind: 'not_placed' };
  }

  const todayKey = referenceDate
    ? toDateKey(referenceDate)
    : productDateKey(new Date());
  const weekStartKey = addCalendarDays(todayKey, -(WEEKLY_GRID_DAYS - 1));

  const [activeBookRow, taskRows, breakRows] = await Promise.all([
    db.query.books.findFirst({
      where: eq(books.catalogSlotId, context.paceGroup.activeCatalogSlotId),
    }),
    db
      .select({
        taskId: batchDailyTasks.id,
        scheduledDate: batchDailyTasks.scheduledDate,
        batchDayNumber: batchDailyTasks.batchDayNumber,
        catalogSlotId: curriculumSteps.catalogSlotId,
        startPage: curriculumSteps.startPage,
        endPage: curriculumSteps.endPage,
        progressStatus: dailyProgress.status,
      })
      .from(batchDailyTasks)
      .innerJoin(
        curriculumSteps,
        eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
      )
      .leftJoin(
        dailyProgress,
        and(
          eq(dailyProgress.taskId, batchDailyTasks.id),
          eq(dailyProgress.profileId, profileId),
        ),
      )
      .where(
        and(
          eq(batchDailyTasks.paceGroupId, context.paceGroup.id),
          eq(batchDailyTasks.publicationStatus, 'published'),
          lte(batchDailyTasks.scheduledDate, todayKey),
        ),
      )
      .orderBy(desc(batchDailyTasks.scheduledDate))
      .limit(MAX_PROGRESS_TASK_ROWS),
    db
      .select({
        startDate: batchBreaks.startDate,
        endDate: batchBreaks.endDate,
      })
      .from(batchBreaks)
      .where(
        and(
          eq(batchBreaks.batchId, context.batch.id),
          or(
            isNull(batchBreaks.paceGroupId),
            eq(batchBreaks.paceGroupId, context.paceGroup.id),
          ),
          lte(batchBreaks.startDate, todayKey),
          gte(batchBreaks.endDate, weekStartKey),
        ),
      )
      .orderBy(asc(batchBreaks.startDate))
      .limit(20),
  ]);

  const scheduledDays: ScheduledDayProgress[] = taskRows.map((row) => ({
    dateKey: toDateKey(row.scheduledDate),
    batchDayNumber: row.batchDayNumber,
    startPage: row.startPage,
    endPage: row.endPage,
    completed: row.progressStatus === 'done',
  }));

  const streak = calculateReadingStreaks(scheduledDays, todayKey);

  const weeklyGrid = buildWeeklyGrid({
    todayKey,
    publishedDays: scheduledDays,
    breakRanges: breakRows.map((b) => ({
      startDate: toDateKey(b.startDate),
      endDate: toDateKey(b.endDate),
    })),
  });

  const recentLog: ReadingLogEntry[] = taskRows
    .slice(0, RECENT_LOG_LIMIT)
    .map((row) => {
      const dateKey = toDateKey(row.scheduledDate);
      return {
        taskId: row.taskId,
        dateKey,
        batchDayNumber: row.batchDayNumber,
        startPage: row.startPage,
        endPage: row.endPage,
        status:
          row.progressStatus === 'done'
            ? 'done'
            : dateKey === todayKey
              ? 'pending_today'
              : 'missed',
      };
    });

  let activeBook: ActiveBookProgress | null = null;
  if (activeBookRow) {
    let rawPagesRead = 0;
    let completedTasks = 0;
    let publishedTasks = 0;

    for (const row of taskRows) {
      if (row.catalogSlotId !== activeBookRow.catalogSlotId) continue;
      publishedTasks += 1;
      if (row.progressStatus === 'done') {
        completedTasks += 1;
        rawPagesRead += Math.max(0, row.endPage - row.startPage + 1);
      }
    }

    const totalPages =
      activeBookRow.pageCount && activeBookRow.pageCount > 0
        ? activeBookRow.pageCount
        : null;
    const pagesRead =
      totalPages !== null ? Math.min(rawPagesRead, totalPages) : rawPagesRead;
    const remainingPages =
      totalPages !== null ? Math.max(0, totalPages - pagesRead) : null;
    const percentComplete =
      totalPages !== null
        ? Math.min(100, Math.round((pagesRead / totalPages) * 100))
        : publishedTasks > 0
          ? Math.min(100, Math.round((completedTasks / publishedTasks) * 100))
          : null;

    activeBook = {
      id: activeBookRow.id,
      title: activeBookRow.title,
      author: activeBookRow.author,
      pagesRead,
      totalPages,
      remainingPages,
      percentComplete,
    };
  }

  return {
    kind: 'ready',
    batchName: context.batch.name,
    paceGroupName: context.paceGroup.name,
    paceGroupMinPages: context.paceGroup.minPages,
    paceGroupMaxPages: context.paceGroup.maxPages,
    todayKey,
    streak,
    activeBook,
    weeklyGrid,
    recentLog,
  };
}

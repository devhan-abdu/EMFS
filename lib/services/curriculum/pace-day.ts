import { and, asc, desc, eq, gte, isNull, lte, or } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchBreaks,
  batchDailyTasks,
  batches,
  books,
  curriculumSteps,
  paceGroups,
} from '@/db/schema';
import {
  addDaysToDateKey,
  evaluateScheduleDay,
  findNextScheduledDay,
  type ActiveBreakInfo,
} from '@/lib/curriculum/day-status';

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

function breakAppliesTo(paceGroupId?: string) {
  return paceGroupId
    ? or(
        isNull(batchBreaks.paceGroupId),
        eq(batchBreaks.paceGroupId, paceGroupId),
      )
    : undefined;
}

export async function getBreaksInRange(
  executor: DbExecutor,
  params: {
    batchId: string;
    paceGroupId?: string;
    fromDateKey: string;
    toDateKey: string;
  },
) {
  return executor
    .select({
      id: batchBreaks.id,
      paceGroupId: batchBreaks.paceGroupId,
      title: batchBreaks.title,
      startDate: batchBreaks.startDate,
      endDate: batchBreaks.endDate,
    })
    .from(batchBreaks)
    .where(
      and(
        eq(batchBreaks.batchId, params.batchId),
        breakAppliesTo(params.paceGroupId),
        lte(batchBreaks.startDate, params.toDateKey),
        gte(batchBreaks.endDate, params.fromDateKey),
      ),
    )
    .orderBy(asc(batchBreaks.startDate));
}

export async function getActiveBreak(
  executor: DbExecutor,
  params: { batchId: string; paceGroupId: string; dateKey: string },
): Promise<ActiveBreakInfo | null> {
  const [row] = await getBreaksInRange(executor, {
    batchId: params.batchId,
    paceGroupId: params.paceGroupId,
    fromDateKey: params.dateKey,
    toDateKey: params.dateKey,
  });
  return row
    ? { title: row.title, startDate: row.startDate, endDate: row.endDate }
    : null;
}

export async function getLastPublishedTask(
  executor: DbExecutor,
  paceGroupId: string,
  catalogSlotId: string,
  upToDateKey: string,
) {
  const [row] = await executor
    .select({
      taskId: batchDailyTasks.id,
      endPage: curriculumSteps.endPage,
      stepNumber: curriculumSteps.stepNumber,
      scheduledDate: batchDailyTasks.scheduledDate,
    })
    .from(batchDailyTasks)
    .innerJoin(
      curriculumSteps,
      eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
    )
    .where(
      and(
        eq(batchDailyTasks.paceGroupId, paceGroupId),
        eq(batchDailyTasks.publicationStatus, 'published'),
        eq(curriculumSteps.catalogSlotId, catalogSlotId), // active book only
        lte(batchDailyTasks.scheduledDate, upToDateKey),
      ),
    )
    .orderBy(
      desc(batchDailyTasks.scheduledDate),
      desc(batchDailyTasks.batchDayNumber),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Everything a page or action needs to know about "today" for one pace group.
 * Overview, task and attendance pages all start from this.
 */
export async function getPaceDayContext(paceGroupId: string, today: string) {
  const [row] = await db
    .select({
      id: paceGroups.id,
      batchId: paceGroups.batchId,
      batchName: batches.name,
      name: paceGroups.name,
      archived: paceGroups.archived,
      minPages: paceGroups.minPages,
      maxPages: paceGroups.maxPages,
      readingDays: paceGroups.readingDays,
      attendanceDay: paceGroups.attendanceDay,
      attendanceCloseTime: paceGroups.attendanceCloseTime,
      activeCatalogSlotId: paceGroups.activeCatalogSlotId,
      bookId: books.id,
      bookTitle: books.title,
      bookAuthor: books.author,
      bookCoverUrl: books.coverUrl,
      pageCount: books.pageCount,
    })
    .from(paceGroups)
    .innerJoin(batches, eq(batches.id, paceGroups.batchId))
    .innerJoin(books, eq(books.catalogSlotId, paceGroups.activeCatalogSlotId))
    .where(eq(paceGroups.id, paceGroupId))
    .limit(1);
  if (!row) return null;

  const [lastPublished, breaks] = await Promise.all([
    getLastPublishedTask(db, row.id, row.activeCatalogSlotId, today),
    getBreaksInRange(db, {
      batchId: row.batchId,
      paceGroupId: row.id,
      fromDateKey: today,
      toDateKey: addDaysToDateKey(today, 90),
    }),
  ]);

  const activeBreakRow =
    breaks.find((b) => b.startDate <= today && b.endDate >= today) ?? null;
  const activeBreak: ActiveBreakInfo | null = activeBreakRow
    ? {
        title: activeBreakRow.title,
        startDate: activeBreakRow.startDate,
        endDate: activeBreakRow.endDate,
      }
    : null;

  const status = evaluateScheduleDay({
    dateKey: today,
    readingDays: row.readingDays,
    attendanceDay: row.attendanceDay,
    activeBreak,
    lastPublishedEndPage: lastPublished?.endPage ?? 0,
    pageCount: row.pageCount,
  });

  const nextDay = findNextScheduledDay({
    fromDateKey: today,
    readingDays: row.readingDays,
    attendanceDay: row.attendanceDay,
    breaks,
  });
  const upcomingBreak = breaks.find((b) => b.startDate > today) ?? null;

  return {
    today,
    group: {
      id: row.id,
      batchId: row.batchId,
      batchName: row.batchName,
      name: row.name,
      archived: row.archived,
      minPages: row.minPages,
      maxPages: row.maxPages,
      readingDays: row.readingDays,
      attendanceDay: row.attendanceDay,
      attendanceCloseTime: row.attendanceCloseTime,
      activeCatalogSlotId: row.activeCatalogSlotId,
    },
    book: {
      id: row.bookId,
      title: row.bookTitle,
      author: row.bookAuthor,
      coverUrl: row.bookCoverUrl,
      pageCount: row.pageCount,
    },
    lastPublished,
    cursor: lastPublished?.endPage ?? 0,
    activeBreak,
    upcomingBreak,
    status,
    nextDay,
  };
}

export type PaceDayContext = NonNullable<
  Awaited<ReturnType<typeof getPaceDayContext>>
>;

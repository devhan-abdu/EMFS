import { and, asc, eq, gt, lte, max } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchDailyTasks,
  books,
  catalogSlots,
  curriculumSteps,
} from '@/db/schema';
import type { PaceDayContext } from '@/lib/services/curriculum/pace-day';

export type BookPhase = 'unknown' | 'active' | 'ending' | 'completed';

export async function getCurrentPage(ctx: PaceDayContext) {
  const [row] = await db
    .select({ page: max(curriculumSteps.endPage) })
    .from(batchDailyTasks)
    .innerJoin(
      curriculumSteps,
      eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
    )
    .where(
      and(
        eq(batchDailyTasks.paceGroupId, ctx.group.id),
        eq(batchDailyTasks.publicationStatus, 'published'),
        lte(batchDailyTasks.scheduledDate, ctx.today), // not future tasks
        eq(curriculumSteps.catalogSlotId, ctx.group.activeCatalogSlotId), // this book only
      ),
    );

  return row?.page ?? 0;
}

export async function getNextCatalogBook(ctx: PaceDayContext) {
  const [current] = await db
    .select({ sequenceOrder: catalogSlots.sequenceOrder })
    .from(catalogSlots)
    .where(eq(catalogSlots.id, ctx.group.activeCatalogSlotId))
    .limit(1);
  if (!current) return null;

  const [next] = await db
    .select({
      catalogSlotId: catalogSlots.id,
      bookId: books.id,
      title: books.title,
      author: books.author,
      coverUrl: books.coverUrl,
      summary: books.summary,
      pageCount: books.pageCount,
    })
    .from(catalogSlots)
    .innerJoin(books, eq(books.catalogSlotId, catalogSlots.id))
    .where(
      and(
        gt(catalogSlots.sequenceOrder, current.sequenceOrder),
        eq(catalogSlots.archived, false),
      ),
    )
    .orderBy(asc(catalogSlots.sequenceOrder))
    .limit(1);

  return next ?? null;
}

export const NEXT_BOOK_PAGES_LEFT = 20;

export async function getBookRunway(ctx: PaceDayContext) {
  const currentPage = await getCurrentPage(ctx);
  const pageCount = ctx.book.pageCount;
  const pagesRemaining =
    pageCount === null ? null : Math.max(0, pageCount - currentPage);
  const stepsLeft =
    pagesRemaining === null
      ? null
      : Math.ceil(pagesRemaining / Math.max(1, ctx.group.maxPages));
  const readingDaysPerWeek = Math.max(1, ctx.group.readingDays.length);
  const daysRemaining =
    stepsLeft === null
      ? null
      : stepsLeft === 0
        ? 0
        : Math.ceil((stepsLeft / readingDaysPerWeek) * 7);
  const progressPercent =
    pageCount && pageCount > 0
      ? Math.min(100, Math.round((currentPage / pageCount) * 100))
      : 0;

  const phase: BookPhase =
    pagesRemaining === null
      ? 'unknown'
      : pagesRemaining === 0
        ? 'completed'
        : pagesRemaining <= NEXT_BOOK_PAGES_LEFT
          ? 'ending'
          : 'active';

  const showNextBook =
    pagesRemaining !== null && pagesRemaining <= NEXT_BOOK_PAGES_LEFT;
  const nextBook = showNextBook ? await getNextCatalogBook(ctx) : null;

  return {
    currentPage,
    pageCount,
    pagesRemaining,
    stepsLeft,
    daysRemaining,
    progressPercent,
    phase,
    nextBook,
  };
}

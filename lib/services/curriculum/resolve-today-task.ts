import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import {
  batchDailyTasks,
  books,
  curriculumSteps,
  paceGroups,
} from '@/db/schema';
import { proposeRange } from '@/lib/curriculum/page-math';

export async function resolveTodayTask(paceGroupId: string) {
  const group = await db.query.paceGroups.findFirst({
    where: eq(paceGroups.id, paceGroupId),
  });

  if (!group) {
    throw new Error('Group or active slot not configured');
  }

  const book = await db.query.books.findFirst({
    where: eq(books.catalogSlotId, group.activeCatalogSlotId),
  });

  if (!book) {
    throw new Error('Book for the active catalog slot is not configured');
  }

  const lastTask = await db.query.batchDailyTasks.findFirst({
    where: and(
      eq(batchDailyTasks.paceGroupId, paceGroupId),
      eq(batchDailyTasks.publicationStatus, 'published'),
    ),
    orderBy: [desc(batchDailyTasks.batchDayNumber)],
  });

  const lastStep = lastTask
    ? await db.query.curriculumSteps.findFirst({
        where: eq(curriculumSteps.id, lastTask.curriculumStepId),
      })
    : null;

  const nextStepNumber =
    lastStep &&
    lastStep.catalogSlotId === group.activeCatalogSlotId &&
    lastStep.paceSize === group.maxPages
      ? lastStep.stepNumber + 1
      : 1;

  const bankStep = await db.query.curriculumSteps.findFirst({
    where: and(
      eq(curriculumSteps.catalogSlotId, group.activeCatalogSlotId),
      eq(curriculumSteps.paceSize, group.maxPages),
      eq(curriculumSteps.stepNumber, nextStepNumber),
    ),
    orderBy: [desc(curriculumSteps.version)],
  });

  const cursor =
    lastStep &&
    lastStep.catalogSlotId === group.activeCatalogSlotId &&
    lastStep.paceSize === group.maxPages
      ? lastStep.endPage
      : 0;

  if (bankStep) {
    const stepPages = bankStep.endPage - bankStep.startPage + 1;
    const isFinalPartialRange =
      book.pageCount !== null && bankStep.endPage === book.pageCount;
    const isWithinPaceBounds =
      stepPages <= group.maxPages &&
      (stepPages >= group.minPages || isFinalPartialRange);

    if (bankStep.startPage === cursor + 1 && isWithinPaceBounds) {
      return {
        isPioneer: false,
        stepNumber: nextStepNumber,
        book,
        step: bankStep,
        range: {
          startPage: bankStep.startPage,
          endPage: bankStep.endPage,
        },
      };
    }
  }

  if (!book.pageCount) {
    throw new Error('Active book page count is not configured');
  }

  const range = proposeRange({
    cursor,
    minPages: group.minPages,
    maxPages: group.maxPages,
    pageCount: book.pageCount,
  });

  return {
    isPioneer: true,
    stepNumber: nextStepNumber,
    book,
    suggestedRange: range,
  };
}

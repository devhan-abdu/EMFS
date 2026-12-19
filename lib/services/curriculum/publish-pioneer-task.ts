import { eq } from 'drizzle-orm';
import { db } from '@/db';
import {
  batchDailyTasks,
  books,
  curriculumSteps,
  paceGroups,
} from '@/db/schema';

export async function createAndPublishPioneerTask(params: {
  paceGroupId: string;
  stepNumber: number;
  content: string;
  startPage: number;
  endPage: number;
  imageUrl?: string;
  batchDayNumber: number;
  scheduledDate: string;
}) {
  return await db.transaction(async (tx) => {
    const group = await tx.query.paceGroups.findFirst({
      where: eq(paceGroups.id, params.paceGroupId),
      columns: {
        id: true,
        batchId: true,
        activeCatalogSlotId: true,
        minPages: true,
        maxPages: true,
      },
    });
    if (!group) throw new Error('Group not found');

    const book = await tx.query.books.findFirst({
      where: eq(books.catalogSlotId, group.activeCatalogSlotId),
    });
    if (!book) throw new Error('Active catalog book not found');

    const pageSpan = params.endPage - params.startPage + 1;
    const isFinalPartialRange = params.endPage === book.pageCount;
    if (
      params.startPage > params.endPage ||
      pageSpan > group.maxPages ||
      (pageSpan < group.minPages && !isFinalPartialRange)
    ) {
      throw new Error(
        `Task must include between ${group.minPages} and ${group.maxPages} pages, except for a final partial range.`,
      );
    }

    const [savedStep] = await tx
      .insert(curriculumSteps)
      .values({
        catalogSlotId: group.activeCatalogSlotId,
        paceSize: group.maxPages,
        stepNumber: params.stepNumber,
        startPage: params.startPage,
        endPage: params.endPage,
        content: params.content,
        imageUrl: params.imageUrl ?? null,
        sourceBatchId: group.batchId,
      })
      .returning();

    const [publishedPost] = await tx
      .insert(batchDailyTasks)
      .values({
        paceGroupId: group.id,
        curriculumStepId: savedStep.id,
        batchDayNumber: params.batchDayNumber,
        scheduledDate: params.scheduledDate,
        publicationStatus: 'published',
        publishedAt: new Date(),
      })
      .returning();

    return { savedStep, publishedPost };
  });
}

import { and, asc, desc, eq, max, or } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchDailyTasks,
  books,
  catalogSlots,
  curriculumSteps,
  paceGroups,
  telegramTaskDeliveries,
} from '@/db/schema';
import { PRODUCT_TIMEZONE } from '@/lib/curriculum/constants';
import {
  describePublishBlockReason,
  evaluateScheduleDay,
} from '@/lib/curriculum/day-status';
import { productDateKey } from '@/lib/curriculum/schedule';
import { localMidnightAsUtc } from '@/lib/curriculum/task-schedule';
import { nextRange } from '@/lib/curriculum/task-engine';
import {
  getActiveBreak,
  getBreaksInRange,
} from '@/lib/services/curriculum/pace-day';
import {
  deleteFromCloudinary,
  isCloudinaryUrl,
} from '@/lib/services/catalog/cloudinary';

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type SaveCurriculumStepInput = {
  batchId: string;
  paceGroupId: string;
  curriculumStepId?: string;
  stepNumber: number;
  startPage: number;
  endPage: number;
  content: string;
  imageUrl?: string;
  profileId: string;
};

export type SaveCurriculumTaskInput = {
  batchId: string;
  paceGroupId: string;
  taskId?: string;
  curriculumStepId?: string;
  batchDayNumber?: number;
  scheduledDate: string;
  localCaptionOverride?: string | null;
  localImageOverride?: string | null;
  clearLocalImageOverride?: boolean;
  pioneerStep?: {
    stepNumber?: number;
    startPage?: number;
    endPage?: number;
    content: string;
    imageUrl: string;
    profileId: string;
  };
};

function assertValidDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Scheduled date must use YYYY-MM-DD format.');
  }
  localMidnightAsUtc(value);
}

function assertValidPageRange(
  input: { startPage: number; endPage: number },
  minPages: number,
  maxPages: number,
  pageCount: number | null,
) {
  const pageSpan = input.endPage - input.startPage + 1;
  const finalPartialRange = pageCount !== null && input.endPage === pageCount;
  if (
    input.startPage < 1 ||
    input.startPage > input.endPage ||
    (pageCount !== null && input.endPage > pageCount) ||
    pageSpan > maxPages ||
    (pageSpan < minPages && !finalPartialRange)
  ) {
    throw new Error(
      `Task must include between ${minPages} and ${maxPages} pages, except for a final partial range.`,
    );
  }
}

async function assertStepMatchesGroup(
  executor: DbTransaction,
  paceGroupId: string,
  curriculumStepId: string,
) {
  const [group] = await executor
    .select({
      id: paceGroups.id,
      batchId: paceGroups.batchId,
      activeCatalogSlotId: paceGroups.activeCatalogSlotId,
      maxPages: paceGroups.maxPages,
    })
    .from(paceGroups)
    .where(eq(paceGroups.id, paceGroupId));
  if (!group) throw new Error('Pace group not found.');

  const [step] = await executor
    .select()
    .from(curriculumSteps)
    .where(eq(curriculumSteps.id, curriculumStepId));
  if (
    !step ||
    step.catalogSlotId !== group.activeCatalogSlotId ||
    step.paceSize !== group.maxPages
  ) {
    throw new Error('Curriculum step does not match the pace group.');
  }

  return { group, step };
}

export async function getTaskRoadmapData(
  batchId: string,
  paceGroupId?: string,
  today = productDateKey(new Date()),
) {
  const groupWhere = paceGroupId
    ? and(eq(paceGroups.batchId, batchId), eq(paceGroups.id, paceGroupId))
    : eq(paceGroups.batchId, batchId);

  const groups = await db
    .select({
      id: paceGroups.id,
      name: paceGroups.name,
      archived: paceGroups.archived,
      minPages: paceGroups.minPages,
      maxPages: paceGroups.maxPages,
      readingDays: paceGroups.readingDays,
      attendanceDay: paceGroups.attendanceDay,
      activeCatalogSlotId: paceGroups.activeCatalogSlotId,
      bookId: books.id,
      bookTitle: books.title,
      pageCount: books.pageCount,
    })
    .from(paceGroups)
    .innerJoin(books, eq(books.catalogSlotId, paceGroups.activeCatalogSlotId))
    .where(groupWhere)
    .orderBy(asc(paceGroups.name));

  if (groups.length === 0) return [];

  // Query batchDailyTasks first so each group's own tasks always have priority
  // and carry their own step content + imageUrl without relying on bankSteps.
  const tasks = await db
    .select({
      taskId: batchDailyTasks.id,
      paceGroupId: batchDailyTasks.paceGroupId,
      curriculumStepId: batchDailyTasks.curriculumStepId,
      batchDayNumber: batchDailyTasks.batchDayNumber,
      scheduledDate: batchDailyTasks.scheduledDate,
      localCaptionOverride: batchDailyTasks.localCaptionOverride,
      localImageOverride: batchDailyTasks.localImageOverride,
      catalogSlotId: curriculumSteps.catalogSlotId,
      publicationStatus: batchDailyTasks.publicationStatus,
      publishedAt: batchDailyTasks.publishedAt,
      stepNumber: curriculumSteps.stepNumber,
      version: curriculumSteps.version,
      startPage: curriculumSteps.startPage,
      endPage: curriculumSteps.endPage,
      content: curriculumSteps.content,
      stepImageUrl: curriculumSteps.imageUrl,
      bookTitle: books.title,
      deliveryId: telegramTaskDeliveries.id,
      deliveryStatus: telegramTaskDeliveries.status,
      attemptCount: telegramTaskDeliveries.attemptCount,
      nextAttemptAt: telegramTaskDeliveries.nextAttemptAt,
      lastError: telegramTaskDeliveries.lastError,
    })
    .from(batchDailyTasks)
    .innerJoin(paceGroups, eq(paceGroups.id, batchDailyTasks.paceGroupId))
    .innerJoin(
      curriculumSteps,
      eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
    )
    .leftJoin(books, eq(books.catalogSlotId, curriculumSteps.catalogSlotId))
    .leftJoin(
      telegramTaskDeliveries,
      eq(telegramTaskDeliveries.taskId, batchDailyTasks.id),
    )
    .where(groupWhere)
    .orderBy(
      asc(paceGroups.name),
      asc(batchDailyTasks.batchDayNumber),
      asc(batchDailyTasks.scheduledDate),
    );

  const stepFilters = groups.map((group) =>
    and(
      eq(curriculumSteps.catalogSlotId, group.activeCatalogSlotId),
      eq(curriculumSteps.paceSize, group.maxPages),
    ),
  );

  // Fetch exactly one latest version per (catalogSlotId, paceSize, stepNumber)
  // so admins are never overwhelmed by duplicate version cards.
  const latestBankSteps = await db
    .selectDistinctOn(
      [
        curriculumSteps.catalogSlotId,
        curriculumSteps.paceSize,
        curriculumSteps.stepNumber,
      ],
      {
        id: curriculumSteps.id,
        catalogSlotId: curriculumSteps.catalogSlotId,
        paceSize: curriculumSteps.paceSize,
        stepNumber: curriculumSteps.stepNumber,
        version: curriculumSteps.version,
        startPage: curriculumSteps.startPage,
        endPage: curriculumSteps.endPage,
        content: curriculumSteps.content,
        imageUrl: curriculumSteps.imageUrl,
      },
    )
    .from(curriculumSteps)
    .where(or(...stepFilters))
    .orderBy(
      asc(curriculumSteps.catalogSlotId),
      asc(curriculumSteps.paceSize),
      asc(curriculumSteps.stepNumber),
      desc(curriculumSteps.version),
    );

  // Lightweight index of version numbers per step so cards can offer on-demand version switching.
  const versionRows = await db
    .select({
      catalogSlotId: curriculumSteps.catalogSlotId,
      paceSize: curriculumSteps.paceSize,
      stepNumber: curriculumSteps.stepNumber,
      version: curriculumSteps.version,
    })
    .from(curriculumSteps)
    .where(or(...stepFilters))
    .orderBy(asc(curriculumSteps.stepNumber), desc(curriculumSteps.version));

  // Breaks come from the shared pace-day service (same rule as publishing).
  const breaksToday = await getBreaksInRange(db, {
    batchId,
    paceGroupId,
    fromDateKey: today,
    toDateKey: today,
  });

  return groups.map((group) => {
    const groupBankSteps = latestBankSteps.filter(
      (step) =>
        step.catalogSlotId === group.activeCatalogSlotId &&
        step.paceSize === group.maxPages,
    );
    const groupTasks = tasks.filter((task) => task.paceGroupId === group.id);
    const lastPublishedTask = groupTasks
      .filter(
        (task) =>
          task.publicationStatus === 'published' &&
          task.catalogSlotId === group.activeCatalogSlotId, // active book only
      )
      .sort((a, b) => b.batchDayNumber - a.batchDayNumber)[0];
    const stepNumber = (lastPublishedTask?.stepNumber ?? 0) + 1;
    const bankStep = groupBankSteps.find(
      (step) => step.stepNumber === stepNumber,
    );
    const range =
      group.pageCount === null
        ? null
        : nextRange(
            lastPublishedTask?.endPage ?? 0,
            group.minPages,
            group.maxPages,
            group.pageCount,
          );

    const activeBreak =
      breaksToday.find(
        (b) => b.paceGroupId === null || b.paceGroupId === group.id,
      ) ?? null;

    const todayStatus = evaluateScheduleDay({
      dateKey: today,
      readingDays: group.readingDays,
      attendanceDay: group.attendanceDay,
      activeBreak: activeBreak
        ? {
            title: activeBreak.title,
            startDate: activeBreak.startDate,
            endDate: activeBreak.endDate,
          }
        : null,
      lastPublishedEndPage: lastPublishedTask?.endPage ?? 0,
      pageCount: group.pageCount,
    });

    const versionsByStep: Record<number, number[]> = {};
    for (const row of versionRows) {
      if (
        row.catalogSlotId !== group.activeCatalogSlotId ||
        row.paceSize !== group.maxPages
      ) {
        continue;
      }
      if (!versionsByStep[row.stepNumber]) {
        versionsByStep[row.stepNumber] = [];
      }
      versionsByStep[row.stepNumber].push(row.version);
    }

    return {
      ...group,
      bankSteps: groupBankSteps,
      versionsByStep,
      tasks: groupTasks,
      todayStatus,
      nextTask: {
        stepNumber,
        batchDayNumber:
          Math.max(0, ...groupTasks.map((task) => task.batchDayNumber)) + 1,
        bankStep,
        startPage:
          bankStep?.startPage ??
          range?.startPage ??
          (lastPublishedTask?.endPage ?? 0) + 1,
        endPage:
          bankStep?.endPage ??
          range?.endPage ??
          (lastPublishedTask?.endPage ?? 0) + group.maxPages,
      },
    };
  });
}

export async function getCurriculumStepVersion(params: {
  paceGroupId: string;
  stepNumber: number;
  version: number;
}) {
  const [group] = await db
    .select({
      activeCatalogSlotId: paceGroups.activeCatalogSlotId,
      maxPages: paceGroups.maxPages,
    })
    .from(paceGroups)
    .where(eq(paceGroups.id, params.paceGroupId))
    .limit(1);

  if (!group) {
    throw new Error('Pace group not found.');
  }

  const [step] = await db
    .select({
      id: curriculumSteps.id,
      stepNumber: curriculumSteps.stepNumber,
      version: curriculumSteps.version,
      startPage: curriculumSteps.startPage,
      endPage: curriculumSteps.endPage,
      content: curriculumSteps.content,
      imageUrl: curriculumSteps.imageUrl,
    })
    .from(curriculumSteps)
    .where(
      and(
        eq(curriculumSteps.catalogSlotId, group.activeCatalogSlotId),
        eq(curriculumSteps.paceSize, group.maxPages),
        eq(curriculumSteps.stepNumber, params.stepNumber),
        eq(curriculumSteps.version, params.version),
      ),
    )
    .limit(1);

  if (!step) {
    throw new Error('Curriculum step version not found.');
  }

  return step;
}

export async function getPaceGroupTaskWorkspaceData(
  paceGroupId: string,
  today = productDateKey(new Date()),
) {
  const [group] = await db
    .select({
      id: paceGroups.id,
      batchId: paceGroups.batchId,
      name: paceGroups.name,
      minPages: paceGroups.minPages,
      maxPages: paceGroups.maxPages,
    })
    .from(paceGroups)
    .where(eq(paceGroups.id, paceGroupId))
    .limit(1);

  if (!group) return null;

  const [roadmapGroup] = await getTaskRoadmapData(
    group.batchId,
    group.id,
    today,
  );
  return {
    group,
    roadmapGroup: roadmapGroup ?? null,
  };
}

export type TaskRoadmapGroup = Awaited<
  ReturnType<typeof getTaskRoadmapData>
>[number];

export async function saveCurriculumStepVersion(
  input: SaveCurriculumStepInput,
) {
  return db.transaction(async (tx) => {
    const [group] = await tx
      .select()
      .from(paceGroups)
      .where(
        and(
          eq(paceGroups.id, input.paceGroupId),
          eq(paceGroups.batchId, input.batchId),
          eq(paceGroups.archived, false),
        ),
      )
      .for('update');
    if (!group) throw new Error('Active pace group not found.');

    await tx
      .select({ id: catalogSlots.id })
      .from(catalogSlots)
      .where(eq(catalogSlots.id, group.activeCatalogSlotId))
      .for('update');

    const [book] = await tx
      .select({ pageCount: books.pageCount })
      .from(books)
      .where(eq(books.catalogSlotId, group.activeCatalogSlotId));
    if (!book) throw new Error('Active catalog book not found.');

    let stepNumber = input.stepNumber;
    let existingImageUrl: string | null = null;
    if (input.curriculumStepId) {
      const [source] = await tx
        .select()
        .from(curriculumSteps)
        .where(eq(curriculumSteps.id, input.curriculumStepId))
        .for('update');
      if (
        !source ||
        source.catalogSlotId !== group.activeCatalogSlotId ||
        source.paceSize !== group.maxPages
      ) {
        throw new Error('Curriculum step does not match the pace group.');
      }
      stepNumber = source.stepNumber;
      existingImageUrl = source.imageUrl;
    }

    if (!Number.isInteger(stepNumber) || stepNumber < 1) {
      throw new Error('Step number must be a positive integer.');
    }
    assertValidPageRange(input, group.minPages, group.maxPages, book.pageCount);

    const imageUrl = input.imageUrl ?? existingImageUrl;
    if (!imageUrl) throw new Error('Upload a task image before saving.');

    const [latest] = await tx
      .select({ version: max(curriculumSteps.version) })
      .from(curriculumSteps)
      .where(
        and(
          eq(curriculumSteps.catalogSlotId, group.activeCatalogSlotId),
          eq(curriculumSteps.paceSize, group.maxPages),
          eq(curriculumSteps.stepNumber, stepNumber),
        ),
      );

    const [step] = await tx
      .insert(curriculumSteps)
      .values({
        catalogSlotId: group.activeCatalogSlotId,
        paceSize: group.maxPages,
        stepNumber,
        version: (latest.version ?? 0) + 1,
        startPage: input.startPage,
        endPage: input.endPage,
        content: input.content,
        imageUrl,
        createdBy: input.profileId,
        sourceBatchId: group.batchId,
      })
      .returning();

    if (!step) throw new Error('Curriculum step version was not saved.');
    return step;
  });
}

export async function saveCurriculumTask(input: SaveCurriculumTaskInput) {
  assertValidDateKey(input.scheduledDate);
  if (
    input.batchDayNumber !== undefined &&
    (!Number.isInteger(input.batchDayNumber) || input.batchDayNumber < 1)
  ) {
    throw new Error('Task day number must be a positive integer.');
  }
  return db.transaction(async (tx) => {
    const [group] = await tx
      .select()
      .from(paceGroups)
      .where(
        and(
          eq(paceGroups.id, input.paceGroupId),
          eq(paceGroups.batchId, input.batchId),
          eq(paceGroups.archived, false),
        ),
      )
      .for('update');
    if (!group) throw new Error('Active pace group not found.');

    const [book] = await tx
      .select({ id: books.id, pageCount: books.pageCount })
      .from(books)
      .where(eq(books.catalogSlotId, group.activeCatalogSlotId));
    if (!book) throw new Error('Active catalog book not found.');

    let existingTask: typeof batchDailyTasks.$inferSelect | undefined;
    let delivery: typeof telegramTaskDeliveries.$inferSelect | undefined;
    if (input.taskId) {
      [existingTask] = await tx
        .select()
        .from(batchDailyTasks)
        .where(eq(batchDailyTasks.id, input.taskId))
        .for('update');
      if (!existingTask || existingTask.paceGroupId !== group.id) {
        throw new Error('Task not found for this pace group.');
      }
      if (existingTask.publicationStatus === 'published') {
        throw new Error('Published tasks cannot be edited.');
      }

      [delivery] = await tx
        .select()
        .from(telegramTaskDeliveries)
        .where(eq(telegramTaskDeliveries.taskId, existingTask.id))
        .for('update');
      if (delivery?.status === 'sending' || delivery?.status === 'sent') {
        throw new Error(
          'A task being delivered or already sent cannot be edited.',
        );
      }
    }

    let step: typeof curriculumSteps.$inferSelect | undefined;
    const curriculumStepId =
      input.curriculumStepId ?? existingTask?.curriculumStepId;
    if (curriculumStepId) {
      ({ step } = await assertStepMatchesGroup(tx, group.id, curriculumStepId));
    } else {
      const pioneer = input.pioneerStep;
      if (!pioneer) {
        throw new Error(
          'Choose a shared task or complete the new task fields.',
        );
      }
      if (!pioneer.imageUrl) {
        throw new Error('Upload a task image before saving.');
      }
      const [lastPublishedTask] = await tx
        .select({
          stepNumber: curriculumSteps.stepNumber,
          endPage: curriculumSteps.endPage,
        })
        .from(batchDailyTasks)
        .innerJoin(
          curriculumSteps,
          eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
        )
        .where(
          and(
            eq(batchDailyTasks.paceGroupId, group.id),
            eq(batchDailyTasks.publicationStatus, 'published'),
            eq(curriculumSteps.catalogSlotId, group.activeCatalogSlotId), // active book only
          ),
        )
        .orderBy(desc(batchDailyTasks.batchDayNumber))
        .limit(1);
      const stepNumber =
        pioneer.stepNumber ?? (lastPublishedTask?.stepNumber ?? 0) + 1;
      if (!Number.isInteger(stepNumber) || stepNumber < 1) {
        throw new Error('Step number must be a positive integer.');
      }
      const range =
        book.pageCount === null
          ? null
          : nextRange(
              lastPublishedTask?.endPage ?? 0,
              group.minPages,
              group.maxPages,
              book.pageCount,
            );
      const startPage =
        pioneer.startPage ??
        range?.startPage ??
        (lastPublishedTask?.endPage ?? 0) + 1;
      const endPage =
        pioneer.endPage ??
        (range?.startPage === startPage
          ? range.endPage
          : startPage + group.maxPages - 1);
      assertValidPageRange(
        { startPage, endPage },
        group.minPages,
        group.maxPages,
        book.pageCount,
      );

      const [existingBankStep] = await tx
        .select({ id: curriculumSteps.id })
        .from(curriculumSteps)
        .where(
          and(
            eq(curriculumSteps.catalogSlotId, group.activeCatalogSlotId),
            eq(curriculumSteps.paceSize, group.maxPages),
            eq(curriculumSteps.stepNumber, stepNumber),
          ),
        )
        .for('update');
      if (existingBankStep) {
        throw new Error(
          'A shared task now exists for this step. Reload and use the shared version.',
        );
      }

      const [latest] = await tx
        .select({ version: max(curriculumSteps.version) })
        .from(curriculumSteps)
        .where(
          and(
            eq(curriculumSteps.catalogSlotId, group.activeCatalogSlotId),
            eq(curriculumSteps.paceSize, group.maxPages),
            eq(curriculumSteps.stepNumber, stepNumber),
          ),
        );
      const [createdStep] = await tx
        .insert(curriculumSteps)
        .values({
          catalogSlotId: group.activeCatalogSlotId,
          paceSize: group.maxPages,
          stepNumber,
          version: (latest.version ?? 0) + 1,
          startPage,
          endPage,
          content: pioneer.content,
          imageUrl: pioneer.imageUrl,
          createdBy: pioneer.profileId,
          sourceBatchId: group.batchId,
        })
        .returning();
      if (!createdStep) throw new Error('Shared task was not saved.');
      step = createdStep;
    }

    if (!step) throw new Error('Curriculum step was not found.');

    const [maxTaskDay] = existingTask
      ? []
      : await tx
          .select({ batchDayNumber: max(batchDailyTasks.batchDayNumber) })
          .from(batchDailyTasks)
          .where(eq(batchDailyTasks.paceGroupId, group.id));
    const batchDayNumber =
      existingTask?.batchDayNumber ??
      input.batchDayNumber ??
      (maxTaskDay?.batchDayNumber ?? 0) + 1;
    let taskId = input.taskId;
    const localImageOverride =
      input.localImageOverride ??
      (input.clearLocalImageOverride
        ? null
        : (existingTask?.localImageOverride ?? null));
    if (!localImageOverride && !step.imageUrl) {
      throw new Error('Upload a task image before saving.');
    }

    const captionOverride = input.localCaptionOverride?.trim() || null;
    const normalizedCaptionOverride =
      captionOverride?.trim() === step.content.trim() ? null : captionOverride;

    if (existingTask) {
      await tx
        .update(batchDailyTasks)
        .set({
          curriculumStepId: step.id,
          batchDayNumber,
          scheduledDate: input.scheduledDate,
          localCaptionOverride: normalizedCaptionOverride,
          localImageOverride,
          publicationStatus: 'draft',
          publishedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(batchDailyTasks.id, existingTask.id));
    } else {
      const [task] = await tx
        .insert(batchDailyTasks)
        .values({
          paceGroupId: group.id,
          curriculumStepId: step.id,
          batchDayNumber,
          scheduledDate: input.scheduledDate,
          localCaptionOverride: normalizedCaptionOverride,
          localImageOverride,
          publicationStatus: 'draft',
          publishedAt: null,
        })
        .returning({ id: batchDailyTasks.id });
      if (!task) throw new Error('Task draft was not saved.');
      taskId = task.id;
    }

    if (!taskId) throw new Error('Task ID was not created.');

    const [savedTask] = await tx
      .select()
      .from(batchDailyTasks)
      .where(eq(batchDailyTasks.id, taskId));
    if (!savedTask) throw new Error('Saved task could not be reloaded.');
    return savedTask;
  });
}

export async function cleanupOrphanedTaskImage(url: string) {
  if (!isCloudinaryUrl(url)) return;

  const [bankReference] = await db
    .select({ id: curriculumSteps.id })
    .from(curriculumSteps)
    .where(eq(curriculumSteps.imageUrl, url))
    .limit(1);
  const [taskReference] = await db
    .select({ id: batchDailyTasks.id })
    .from(batchDailyTasks)
    .where(eq(batchDailyTasks.localImageOverride, url))
    .limit(1);
  if (bankReference || taskReference) return;

  try {
    await deleteFromCloudinary(url);
  } catch (error) {
    console.error('Task image cleanup failed', {
      code: 'TASK_IMAGE_CLEANUP_FAILED',
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
  }
}

export async function manageTaskDelivery(params: {
  batchId: string;
  paceGroupId: string;
  taskId: string;
  intent: 'retry' | 'publish_now';
}) {
  return db.transaction(async (tx) => {
    const [task] = await tx
      .select()
      .from(batchDailyTasks)
      .where(eq(batchDailyTasks.id, params.taskId))
      .for('update');
    if (!task || task.paceGroupId !== params.paceGroupId) {
      throw new Error('Task not found for this pace group.');
    }
    const [group] = await tx
      .select()
      .from(paceGroups)
      .where(
        and(
          eq(paceGroups.id, task.paceGroupId),
          eq(paceGroups.batchId, params.batchId),
        ),
      );
    if (!group) throw new Error('Pace group not found for this batch.');

    const [delivery] = await tx
      .select()
      .from(telegramTaskDeliveries)
      .where(eq(telegramTaskDeliveries.taskId, task.id))
      .for('update');

    if (params.intent === 'publish_now') {
      if (task.publicationStatus === 'published') {
        throw new Error('Task is already published.');
      }
      const todayKey = productDateKey();
      if (task.scheduledDate !== todayKey) {
        throw new Error('Only today’s prepared task can be published here.');
      }
      const [book] = await tx
        .select({ pageCount: books.pageCount })
        .from(books)
        .where(eq(books.catalogSlotId, group.activeCatalogSlotId))
        .limit(1);
      const [lastPublished] = await tx
        .select({ endPage: curriculumSteps.endPage })
        .from(batchDailyTasks)
        .innerJoin(
          curriculumSteps,
          eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
        )
        .where(
          and(
            eq(batchDailyTasks.paceGroupId, group.id),
            eq(batchDailyTasks.publicationStatus, 'published'),
            eq(curriculumSteps.catalogSlotId, group.activeCatalogSlotId), // active book only
          ),
        )
        .orderBy(desc(batchDailyTasks.batchDayNumber))
        .limit(1);
      const activeBreak = await getActiveBreak(tx, {
        batchId: params.batchId,
        paceGroupId: group.id,
        dateKey: todayKey,
      });
      const dayStatus = evaluateScheduleDay({
        dateKey: todayKey,
        readingDays: group.readingDays,
        attendanceDay: group.attendanceDay,
        activeBreak: activeBreak ?? null,
        lastPublishedEndPage: lastPublished?.endPage ?? 0,
        pageCount: book?.pageCount ?? null,
      });
      const blockMessage = describePublishBlockReason(dayStatus);
      if (blockMessage) {
        throw new Error(blockMessage);
      }
      if (delivery?.status === 'sent') {
        throw new Error('Task has already been sent to Telegram.');
      }
      const now = new Date();
      if (delivery?.status === 'sending') {
        if (delivery.leaseExpiresAt && delivery.leaseExpiresAt > now) {
          throw new Error('Task is currently being published.');
        }
      }
      if (delivery) {
        await tx
          .update(telegramTaskDeliveries)
          .set({
            status: 'pending',
            scheduledAt: now,
            nextAttemptAt: now,
            attemptCount: 0,
            leaseExpiresAt: null,
            telegramChatId: null,
            telegramMessageId: null,
            sentAt: null,
            lastError: null,
            updatedAt: now,
          })
          .where(eq(telegramTaskDeliveries.id, delivery.id));
      } else {
        await tx.insert(telegramTaskDeliveries).values({
          taskId: task.id,
          status: 'pending',
          scheduledAt: now,
          nextAttemptAt: now,
          timeZone: PRODUCT_TIMEZONE,
        });
      }
      return 'Task queued for immediate Telegram publishing.';
    }

    if (!delivery) throw new Error('Task has not been published yet.');
    if (delivery.status !== 'failed') {
      throw new Error('Only failed task deliveries can be retried.');
    }
    await tx
      .update(telegramTaskDeliveries)
      .set({
        status: 'pending',
        scheduledAt: new Date(),
        nextAttemptAt: new Date(),
        attemptCount: 0,
        leaseExpiresAt: null,
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(telegramTaskDeliveries.id, delivery.id));
    return 'Task delivery queued for retry.';
  });
}

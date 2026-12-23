import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { and, desc, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchDailyTasks,
  batches,
  books,
  catalogSlots,
  curriculumSteps,
  paceGroups,
} from '@/db/schema';
import {
  readCloudinaryConfig,
  uploadToCloudinary,
} from '@/lib/services/catalog/cloudinary';
import { processCoverImage } from '@/lib/services/catalog/process-cover-image';

import { topicKey, type ImportConfig } from './config';
import type { ImportPlan, PlannedTask } from './plan';

export type ApplyOptions = {
  /** false = read-only rehearsal; nothing is written or uploaded. */
  apply: boolean;
  /** Folder that image paths in the plan are relative to. */
  exportDir: string;
};

export type ApplyLine = {
  level: 'info' | 'warning' | 'error';
  text: string;
};

export type ApplyResult = {
  lines: ApplyLine[];
  counts: {
    tasksCreated: number;
    tasksAlreadyImported: number;
    tasksFailed: number;
    stepsCreated: number;
    stepsReused: number;
    booksCreated: number;
    groupsCreated: number;
  };
};

type BookState = {
  title: string;
  order: number;
  slotId: string | null; // null = does not exist yet
  bookId: string | null;
  pageCount: number | null;
  coverUrl: string | null;
  needsPageCountUpdate: boolean;
  author?: string;
  usable: boolean;
};

type GroupState = {
  id: string | null; // null = does not exist yet
  usable: boolean;
};

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

async function uploadTaskImage(absolutePath: string): Promise<string> {
  const body = new Uint8Array(await readFile(absolutePath));
  const processed = await processCoverImage({
    body,
    declaredType: MIME_BY_EXT[path.extname(absolutePath).toLowerCase()],
  });
  if (!processed.ok) {
    throw new Error(processed.errors.map((e) => e.message).join('; '));
  }
  const uploaded = await uploadToCloudinary(
    { body: processed.data.body, contentType: processed.data.contentType },
    {
      ...readCloudinaryConfig(),
      folder: process.env.CLOUDINARY_TASKS_FOLDER?.trim() || 'emfs-tasks',
    },
  );
  return uploaded.secureUrl;
}

const label = (t: PlannedTask) =>
  `${t.paceGroup} / ${t.bookTitle} step ${t.stepNumber} (msg ${t.messageIds[0]})`;

/**
 * Writes an import plan to the database. A step is created once per
 * (book, pace size, step number); later pace groups with the same page range
 * reuse it, and keep their own wording as an override on their daily task.
 * Safe to rerun: a task is skipped when its pace group already has a task on
 * that date.
 */
export async function applyImportPlan(
  plan: ImportPlan,
  config: ImportConfig,
  options: ApplyOptions,
): Promise<ApplyResult> {
  const lines: ApplyLine[] = [];
  const log = (level: ApplyLine['level'], text: string) =>
    lines.push({ level, text });
  const counts: ApplyResult['counts'] = {
    tasksCreated: 0,
    tasksAlreadyImported: 0,
    tasksFailed: 0,
    stepsCreated: 0,
    stepsReused: 0,
    booksCreated: 0,
    groupsCreated: 0,
  };
  const verb = options.apply ? '' : 'would ';

  const okTasks = plan.tasks.filter((t) => t.status === 'ok');

  // ── Batch ──────────────────────────────────────────────────────────────
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const [batch] = await db
    .select({
      id: batches.id,
      name: batches.name,
      readingDays: batches.readingDays,
      attendanceDay: batches.attendanceDay,
      attendanceTime: batches.attendanceTime,
    })
    .from(batches)
    .where(
      isUuid.test(config.batch)
        ? eq(batches.id, config.batch)
        : sql`lower(btrim(${batches.name})) = lower(btrim(${config.batch}))`,
    )
    .limit(1);
  if (!batch) {
    log('error', `Batch "${config.batch}" not found. Nothing was written.`);
    counts.tasksFailed = okTasks.length;
    return { lines, counts };
  }
  log('info', `Batch: ${batch.name}`);

  // ── Books (catalog) ────────────────────────────────────────────────────
  const usedTitles = new Set(
    okTasks.map((t) => t.bookTitle).filter((t): t is string => !!t),
  );
  const bookStates = new Map<string, BookState>();

  for (const cfg of [...config.books].sort((a, b) => a.order - b.order)) {
    const used = usedTitles.has(cfg.title);

    const [existing] = await db
      .select({
        id: books.id,
        slotId: books.catalogSlotId,
        pageCount: books.pageCount,
        coverUrl: books.coverUrl,
      })
      .from(books)
      .where(sql`lower(btrim(${books.title})) = lower(btrim(${cfg.title}))`)
      .limit(1);

    const hint = plan.pageCountHints.get(cfg.title);
    const known =
      existing?.pageCount ?? cfg.pageCount ?? hint?.pageCount ?? null;
    const state: BookState = {
      title: cfg.title,
      order: cfg.order,
      slotId: existing?.slotId ?? null,
      bookId: existing?.id ?? null,
      pageCount: known,
      coverUrl: existing?.coverUrl ?? null,
      needsPageCountUpdate:
        !!existing && existing.pageCount === null && known !== null,
      author: cfg.author,
      usable: true,
    };

    // The catalog order must not collide with a different book.
    if (!existing) {
      const [slotAtOrder] = await db
        .select({
          id: catalogSlots.id,
          title: books.title,
        })
        .from(catalogSlots)
        .leftJoin(books, eq(books.catalogSlotId, catalogSlots.id))
        .where(eq(catalogSlots.sequenceOrder, cfg.order))
        .limit(1);
      if (slotAtOrder?.title) {
        state.usable = false;
        log(
          'error',
          `"${cfg.title}" should be catalog number ${cfg.order}, but that place is taken by "${slotAtOrder.title}". Fix the order in the config.`,
        );
      } else if (slotAtOrder) {
        state.slotId = slotAtOrder.id; // empty slot: reuse it
      }
    }

    if (state.usable) {
      if (!existing) {
        log(
          'info',
          `${verb}create catalog book #${cfg.order} "${cfg.title}" (${state.pageCount ?? 'page count unknown'}${state.pageCount ? ' pages' : ''})`,
        );
      } else if (state.needsPageCountUpdate) {
        log(
          'info',
          `${verb}set "${cfg.title}" page count to ${state.pageCount}`,
        );
      }
      if (!existing?.pageCount && cfg.pageCount === undefined && hint) {
        log(
          'warning',
          `"${cfg.title}" page count ${hint.pageCount} comes from the tasks (${hint.note}).` +
            (hint.conflicts.length
              ? ` Other pace groups reached ${hint.conflicts.join(', ')}; the largest was used. Set "pageCount" in the config to be sure.`
              : ''),
        );
      }
      if (state.pageCount === null) {
        log(
          used ? 'warning' : 'info',
          used
            ? `"${cfg.title}" has no page count yet (the book is still being read, or no task reaches its end). Add "pageCount" in the config. The app cannot propose the next range until it is set.`
            : `"${cfg.title}" has no tasks yet and no page count. Add "pageCount" before a pace group starts it.`,
        );
      }
    }
    bookStates.set(cfg.title, state);
  }

  // Create the whole catalog first, in reading order, even for books that no
  // task has reached yet.
  if (options.apply) {
    for (const book of [...bookStates.values()].sort(
      (a, b) => a.order - b.order,
    )) {
      if (!book.usable) continue;
      if (!book.bookId) {
        const created = await db.transaction(async (tx) => {
          const slotId =
            book.slotId ??
            (
              await tx
                .insert(catalogSlots)
                .values({ sequenceOrder: book.order })
                .returning({ id: catalogSlots.id })
            )[0].id;
          const [row] = await tx
            .insert(books)
            .values({
              title: book.title,
              author: book.author ?? null,
              pageCount: book.pageCount,
              catalogSlotId: slotId,
            })
            .returning({ id: books.id });
          return { slotId, bookId: row.id };
        });
        book.slotId = created.slotId;
        book.bookId = created.bookId;
        counts.booksCreated += 1;
      } else if (book.needsPageCountUpdate) {
        await db
          .update(books)
          .set({ pageCount: book.pageCount, updatedAt: new Date() })
          .where(eq(books.id, book.bookId));
        book.needsPageCountUpdate = false;
      }
    }
  }

  // ── Pace groups ────────────────────────────────────────────────────────
  const groupStates = new Map<number, GroupState>();
  for (const [topicIndex, topic] of config.topics.entries()) {
    const key = topicKey(topic, topicIndex);
    if (!okTasks.some((t) => t.topicRootId === key)) continue;
    if (!topic.storeDailyTasks) continue; // task bank only: no pace group needed
    const [existing] = await db
      .select({
        id: paceGroups.id,
        minPages: paceGroups.minPages,
        maxPages: paceGroups.maxPages,
      })
      .from(paceGroups)
      .where(
        and(
          eq(paceGroups.batchId, batch.id),
          sql`lower(btrim(${paceGroups.name})) = lower(btrim(${topic.paceGroup}))`,
        ),
      )
      .limit(1);

    if (
      existing &&
      (existing.maxPages !== topic.maxPages ||
        existing.minPages !== topic.minPages)
    ) {
      groupStates.set(key, { id: existing.id, usable: false });
      log(
        'error',
        `Pace group "${topic.paceGroup}" already exists with ${existing.minPages}-${existing.maxPages} pages, but the config says ${topic.minPages}-${topic.maxPages}. Its tasks were skipped.`,
      );
    } else {
      groupStates.set(key, { id: existing?.id ?? null, usable: true });
      if (!existing) {
        log(
          'info',
          `${verb}create pace group "${topic.paceGroup}" (${topic.minPages}-${topic.maxPages} pages)`,
        );
      }
    }
  }

  // ── Tasks, per pace group in posting order ─────────────────────────────
  for (const [topicIndex, topic] of config.topics.entries()) {
    const key = topicKey(topic, topicIndex);
    const bankOnly = !topic.storeDailyTasks;
    const group: GroupState | undefined = bankOnly
      ? { id: null, usable: true }
      : groupStates.get(key);
    if (!group) continue;
    const groupTasks = okTasks
      .filter((t) => t.topicRootId === key)
      .sort((a, b) => a.batchDayNumber - b.batchDayNumber);

    const existingTasks =
      group.id && !bankOnly
        ? await db
            .select({
              date: batchDailyTasks.scheduledDate,
              day: batchDailyTasks.batchDayNumber,
            })
            .from(batchDailyTasks)
            .where(eq(batchDailyTasks.paceGroupId, group.id))
        : [];
    const existingDates = new Set(existingTasks.map((e) => e.date));
    const existingDays = new Set(existingTasks.map((e) => e.day));

    let lastSlotId: string | null = null;
    let lastBookTitle: string | null = null;

    for (const task of groupTasks) {
      const book = bookStates.get(task.bookTitle!)!;
      if (!group.usable || !book.usable) {
        counts.tasksFailed += 1;
        log(
          'error',
          `Skipped ${label(task)}: its pace group or book is not usable.`,
        );
        continue;
      }
      if (book.pageCount !== null && task.endPage! > book.pageCount) {
        log(
          'warning',
          `${label(task)} ends at page ${task.endPage}, past the inferred book length (${book.pageCount}); retaining the explicit range.`,
        );
      }
      if (!bankOnly && existingDates.has(task.scheduledDate)) {
        counts.tasksAlreadyImported += 1;
        continue;
      }
      if (!bankOnly && existingDays.has(task.batchDayNumber)) {
        counts.tasksFailed += 1;
        log(
          'error',
          `Skipped ${label(task)}: day number ${task.batchDayNumber} is already used by a different date in this pace group.`,
        );
        continue;
      }

      try {
        // 1. Make sure the pace group exists.
        if (!bankOnly && !group.id && options.apply) {
          const [created] = await db
            .insert(paceGroups)
            .values({
              batchId: batch.id,
              name: topic.paceGroup,
              minPages: topic.minPages,
              maxPages: topic.maxPages,
              readingDays: batch.readingDays,
              attendanceDay: batch.attendanceDay,
              attendanceTime: batch.attendanceTime,
              activeCatalogSlotId: book.slotId!,
            })
            .returning({ id: paceGroups.id });
          group.id = created.id;
          counts.groupsCreated += 1;
        }

        // 2. Find or create the curriculum step for this book/pace/step.
        const candidates = book.slotId
          ? await db
              .select({
                id: curriculumSteps.id,
                version: curriculumSteps.version,
                imageUrl: curriculumSteps.imageUrl,
                startPage: curriculumSteps.startPage,
                endPage: curriculumSteps.endPage,
                amharicStartPage: curriculumSteps.amharicStartPage,
                amharicEndPage: curriculumSteps.amharicEndPage,
                content: curriculumSteps.content,
              })
              .from(curriculumSteps)
              .where(
                and(
                  eq(curriculumSteps.catalogSlotId, book.slotId),
                  eq(curriculumSteps.paceSize, task.maxPages),
                  eq(curriculumSteps.stepNumber, task.stepNumber!),
                ),
              )
              .orderBy(desc(curriculumSteps.version))
          : [];

        const reuse = candidates.find(
          (c) =>
            c.startPage === task.startPage &&
            c.endPage === task.endPage &&
            ((c.amharicStartPage === task.amharicStartPage &&
              c.amharicEndPage === task.amharicEndPage) ||
              (c.amharicStartPage === null && c.amharicEndPage === null) ||
              (task.amharicStartPage === null && task.amharicEndPage === null)),
        );
        const needsAmharicRange =
          !!reuse &&
          reuse.amharicStartPage === null &&
          reuse.amharicEndPage === null &&
          task.amharicStartPage !== null &&
          task.amharicEndPage !== null;
        const nextVersion = (candidates[0]?.version ?? 0) + 1;
        if (!reuse && candidates.length > 0) {
          log(
            'warning',
            `${label(task)}: step already exists with a different page range; ${verb}create version ${nextVersion}.`,
          );
        }

        const needsImage = !reuse || reuse.imageUrl === null;
        let imageUrl: string | null = reuse?.imageUrl ?? null;
        if (needsImage && options.apply && task.imagePath) {
          imageUrl = await uploadTaskImage(
            path.resolve(options.exportDir, task.imagePath!),
          );
        }

        const contentOverride =
          reuse && reuse.content.trim() !== task.contentHtml.trim()
            ? task.contentHtml
            : null;

        // The first task of a book gives it a cover until a real one is set.
        const setCover =
          task.stepNumber === 1 &&
          book.coverUrl === null &&
          book.bookId !== null;
        if (setCover && !options.apply) {
          log(
            'info',
            `would use the first task image of "${book.title}" as its cover`,
          );
          book.coverUrl = '(pending)';
        }

        if (bankOnly && reuse && !needsImage) {
          counts.tasksAlreadyImported += 1;
          continue;
        }

        if (!options.apply) {
          if (reuse) counts.stepsReused += 1;
          else counts.stepsCreated += 1;
          if (!bankOnly) counts.tasksCreated += 1;
          lastSlotId = book.slotId;
          lastBookTitle = book.title;
          continue;
        }

        // 3. Write step (if new) and the daily task together.
        await db.transaction(async (tx) => {
          let stepId = reuse?.id;
          if (!reuse) {
            const [step] = await tx
              .insert(curriculumSteps)
              .values({
                catalogSlotId: book.slotId!,
                paceSize: task.maxPages,
                stepNumber: task.stepNumber!,
                version: nextVersion,
                startPage: task.startPage!,
                endPage: task.endPage!,
                amharicStartPage: task.amharicStartPage,
                amharicEndPage: task.amharicEndPage,
                content: task.contentHtml,
                imageUrl,
                sourceBatchId: batch.id,
              })
              .returning({ id: curriculumSteps.id });
            stepId = step.id;
          } else if (reuse.imageUrl === null && imageUrl) {
            await tx
              .update(curriculumSteps)
              .set({ imageUrl, updatedAt: new Date() })
              .where(eq(curriculumSteps.id, reuse.id));
          }
          if (needsAmharicRange && reuse) {
            await tx
              .update(curriculumSteps)
              .set({
                amharicStartPage: task.amharicStartPage,
                amharicEndPage: task.amharicEndPage,
                updatedAt: new Date(),
              })
              .where(eq(curriculumSteps.id, reuse.id));
          }

          if (!bankOnly) {
            await tx.insert(batchDailyTasks).values({
              paceGroupId: group.id!,
              curriculumStepId: stepId!,
              batchDayNumber: task.batchDayNumber,
              scheduledDate: task.scheduledDate,
              localCaptionOverride: contentOverride,
              publicationStatus: 'published',
              publishedAt: new Date(task.postedAtUnix * 1000),
            });
          }

          if (setCover && imageUrl) {
            await tx
              .update(books)
              .set({ coverUrl: imageUrl, updatedAt: new Date() })
              .where(eq(books.id, book.bookId!));
          }
        });
        if (setCover && imageUrl) book.coverUrl = imageUrl;

        if (reuse) counts.stepsReused += 1;
        else counts.stepsCreated += 1;
        if (!bankOnly) counts.tasksCreated += 1;
        existingDates.add(task.scheduledDate);
        existingDays.add(task.batchDayNumber);
        lastSlotId = book.slotId;
        lastBookTitle = book.title;
      } catch (error) {
        counts.tasksFailed += 1;
        log(
          'error',
          `Failed ${label(task)}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    // 5. Point the pace group at the book it is reading now.
    if (lastBookTitle && !bankOnly) {
      if (options.apply && group.id && lastSlotId) {
        await db
          .update(paceGroups)
          .set({ activeCatalogSlotId: lastSlotId, updatedAt: new Date() })
          .where(eq(paceGroups.id, group.id));
      }
      log(
        'info',
        `${verb}set "${topic.paceGroup}" active book to "${lastBookTitle}"`,
      );
    }
  }

  return { lines, counts };
}

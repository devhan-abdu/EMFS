import 'server-only';

import { and, asc, desc, eq, lte } from 'drizzle-orm';
import { z } from 'zod';

import { db } from '@/db';
import {
  batchDailyTasks,
  books,
  catalogSlots,
  curriculumSteps,
  dailyProgress,
} from '@/db/schema';
import { productDateKey, toDateKey } from '@/lib/curriculum/schedule';
import { resolveMemberActiveContext } from '@/lib/services/progress/member-context';

export const MAX_BOOKSHELF_BOOKS = 100;
export const MAX_BOOK_TASKS = 200;

export type MemberBookShelfStatus = 'active' | 'completed' | 'upcoming';

export type MemberBookshelfItem = {
  id: string;
  catalogSlotId: string;
  sequenceOrder: number;
  title: string;
  author: string | null;
  coverUrl: string | null;
  summary: string | null;
  pageCount: number | null;
  status: MemberBookShelfStatus;
  pagesRead: number;
  totalPages: number | null;
  percentComplete: number | null;
  completedTasks: number;
  publishedTasks: number;
};

export type MemberBookshelfResult =
  | { kind: 'not_placed' }
  | {
      kind: 'ready';
      batchName: string;
      paceGroupName: string;
      paceGroupMinPages: number;
      paceGroupMaxPages: number;
      active: MemberBookshelfItem | null;
      completed: MemberBookshelfItem[];
      upcoming: MemberBookshelfItem[];
    };

export type MemberBookTaskEntry = {
  taskId: string;
  batchDayNumber: number;
  scheduledDate: string;
  startPage: number;
  endPage: number;
  isCompleted: boolean;
  completedAt: Date | null;
};

export type MemberBookDetailResult =
  | { kind: 'not_placed' }
  | { kind: 'not_found' }
  | {
      kind: 'ready';
      batchName: string;
      paceGroupName: string;
      paceGroupMinPages: number;
      paceGroupMaxPages: number;
      book: MemberBookshelfItem;
      tasks: MemberBookTaskEntry[];
    };

const bookIdSchema = z.string().uuid();

type SlotProgressStats = {
  pagesRead: number;
  completedTasks: number;
  publishedTasks: number;
};

export function classifyBookShelfStatus(
  slotSequenceOrder: number,
  activeSequenceOrder: number | null,
): MemberBookShelfStatus {
  if (activeSequenceOrder === null) {
    return 'upcoming';
  }
  if (slotSequenceOrder === activeSequenceOrder) {
    return 'active';
  }
  if (slotSequenceOrder < activeSequenceOrder) {
    return 'completed';
  }
  return 'upcoming';
}

export function computeBookCompletionPercent(input: {
  pagesRead: number;
  totalPages: number | null;
  completedTasks: number;
  publishedTasks: number;
}): number | null {
  if (input.totalPages !== null && input.totalPages > 0) {
    return Math.min(
      100,
      Math.round((input.pagesRead / input.totalPages) * 100),
    );
  }
  if (input.publishedTasks > 0) {
    return Math.min(
      100,
      Math.round((input.completedTasks / input.publishedTasks) * 100),
    );
  }
  return null;
}

function buildBookshelfItem(
  row: {
    id: string;
    catalogSlotId: string;
    sequenceOrder: number;
    title: string;
    author: string | null;
    coverUrl: string | null;
    summary: string | null;
    pageCount: number | null;
  },
  activeSequenceOrder: number | null,
  stats: SlotProgressStats | undefined,
): MemberBookshelfItem {
  const rawPagesRead = stats?.pagesRead ?? 0;
  const totalPages = row.pageCount && row.pageCount > 0 ? row.pageCount : null;
  const pagesRead =
    totalPages !== null ? Math.min(rawPagesRead, totalPages) : rawPagesRead;
  const completedTasks = stats?.completedTasks ?? 0;
  const publishedTasks = stats?.publishedTasks ?? 0;

  return {
    id: row.id,
    catalogSlotId: row.catalogSlotId,
    sequenceOrder: row.sequenceOrder,
    title: row.title,
    author: row.author,
    coverUrl: row.coverUrl,
    summary: row.summary,
    pageCount: row.pageCount,
    status: classifyBookShelfStatus(row.sequenceOrder, activeSequenceOrder),
    pagesRead,
    totalPages,
    percentComplete: computeBookCompletionPercent({
      pagesRead,
      totalPages,
      completedTasks,
      publishedTasks,
    }),
    completedTasks,
    publishedTasks,
  };
}

export async function getMemberBookshelf(
  profileId: string,
  referenceDate?: Date | string,
): Promise<MemberBookshelfResult> {
  const context = await resolveMemberActiveContext(profileId);
  if (!context) {
    return { kind: 'not_placed' };
  }

  const todayKey = referenceDate
    ? toDateKey(referenceDate)
    : productDateKey(new Date());

  const [slotBooks, taskRows] = await Promise.all([
    db
      .select({
        id: books.id,
        catalogSlotId: books.catalogSlotId,
        sequenceOrder: catalogSlots.sequenceOrder,
        title: books.title,
        author: books.author,
        coverUrl: books.coverUrl,
        summary: books.summary,
        pageCount: books.pageCount,
      })
      .from(catalogSlots)
      .innerJoin(books, eq(books.catalogSlotId, catalogSlots.id))
      .where(eq(catalogSlots.archived, false))
      .orderBy(asc(catalogSlots.sequenceOrder))
      .limit(MAX_BOOKSHELF_BOOKS),
    db
      .select({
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
      .limit(MAX_BOOK_TASKS * 5),
  ]);

  const activeSlotRow = slotBooks.find(
    (row) => row.catalogSlotId === context.paceGroup.activeCatalogSlotId,
  );
  const activeSequenceOrder = activeSlotRow?.sequenceOrder ?? null;

  const statsBySlot = new Map<string, SlotProgressStats>();
  for (const row of taskRows) {
    const current = statsBySlot.get(row.catalogSlotId) ?? {
      pagesRead: 0,
      completedTasks: 0,
      publishedTasks: 0,
    };
    current.publishedTasks += 1;
    if (row.progressStatus === 'done') {
      current.completedTasks += 1;
      current.pagesRead += Math.max(0, row.endPage - row.startPage + 1);
    }
    statsBySlot.set(row.catalogSlotId, current);
  }

  let active: MemberBookshelfItem | null = null;
  const completed: MemberBookshelfItem[] = [];
  const upcoming: MemberBookshelfItem[] = [];

  for (const row of slotBooks) {
    const item = buildBookshelfItem(
      row,
      activeSequenceOrder,
      statsBySlot.get(row.catalogSlotId),
    );
    if (item.status === 'active') {
      active = item;
    } else if (item.status === 'completed') {
      completed.push(item);
    } else {
      upcoming.push(item);
    }
  }

  return {
    kind: 'ready',
    batchName: context.batch.name,
    paceGroupName: context.paceGroup.name,
    paceGroupMinPages: context.paceGroup.minPages,
    paceGroupMaxPages: context.paceGroup.maxPages,
    active,
    completed,
    upcoming,
  };
}

export async function getMemberBookDetail(
  profileId: string,
  bookId: string,
  referenceDate?: Date | string,
): Promise<MemberBookDetailResult> {
  const parsedBookId = bookIdSchema.safeParse(bookId);
  if (!parsedBookId.success) {
    return { kind: 'not_found' };
  }

  const context = await resolveMemberActiveContext(profileId);
  if (!context) {
    return { kind: 'not_placed' };
  }

  const todayKey = referenceDate
    ? toDateKey(referenceDate)
    : productDateKey(new Date());

  const [targetRow] = await db
    .select({
      id: books.id,
      catalogSlotId: books.catalogSlotId,
      sequenceOrder: catalogSlots.sequenceOrder,
      title: books.title,
      author: books.author,
      coverUrl: books.coverUrl,
      summary: books.summary,
      pageCount: books.pageCount,
    })
    .from(books)
    .innerJoin(catalogSlots, eq(catalogSlots.id, books.catalogSlotId))
    .where(
      and(eq(books.id, parsedBookId.data), eq(catalogSlots.archived, false)),
    )
    .limit(1);

  if (!targetRow) {
    return { kind: 'not_found' };
  }

  const [activeSlot, taskRows] = await Promise.all([
    db.query.catalogSlots.findFirst({
      where: eq(catalogSlots.id, context.paceGroup.activeCatalogSlotId),
    }),
    db
      .select({
        taskId: batchDailyTasks.id,
        batchDayNumber: batchDailyTasks.batchDayNumber,
        scheduledDate: batchDailyTasks.scheduledDate,
        startPage: curriculumSteps.startPage,
        endPage: curriculumSteps.endPage,
        progressStatus: dailyProgress.status,
        completedAt: dailyProgress.completedAt,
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
          eq(curriculumSteps.catalogSlotId, targetRow.catalogSlotId),
          eq(batchDailyTasks.publicationStatus, 'published'),
          lte(batchDailyTasks.scheduledDate, todayKey),
        ),
      )
      .orderBy(desc(batchDailyTasks.batchDayNumber))
      .limit(MAX_BOOK_TASKS),
  ]);

  let pagesRead = 0;
  let completedTasks = 0;
  const tasks: MemberBookTaskEntry[] = taskRows.map((row) => {
    const isCompleted = row.progressStatus === 'done';
    if (isCompleted) {
      completedTasks += 1;
      pagesRead += Math.max(0, row.endPage - row.startPage + 1);
    }
    return {
      taskId: row.taskId,
      batchDayNumber: row.batchDayNumber,
      scheduledDate: toDateKey(row.scheduledDate),
      startPage: row.startPage,
      endPage: row.endPage,
      isCompleted,
      completedAt: row.completedAt ?? null,
    };
  });

  const book = buildBookshelfItem(
    targetRow,
    activeSlot?.sequenceOrder ?? null,
    {
      pagesRead,
      completedTasks,
      publishedTasks: taskRows.length,
    },
  );

  return {
    kind: 'ready',
    batchName: context.batch.name,
    paceGroupName: context.paceGroup.name,
    paceGroupMinPages: context.paceGroup.minPages,
    paceGroupMaxPages: context.paceGroup.maxPages,
    book,
    tasks,
  };
}

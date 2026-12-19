import { and, asc, count, countDistinct, eq, inArray } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchMemberships,
  batches,
  books,
  catalogSlots,
  curriculumSteps,
  paceGroupMemberships,
  paceGroups,
} from '@/db/schema';
import {
  getCatalogSchema,
  zodErrorToFieldErrors,
  type ActionResult,
  type GetCatalogInput,
} from '@/lib/validations/catalog';

export type CatalogBookItem = {
  id: string;
  catalogSlotId: string;
  title: string;
  author: string | null;
  coverUrl: string | null;
  summary: string | null;
  pageCount: number | null;
  sequenceOrder: number;
  createdAt: Date;
  updatedAt: Date;
  tasksCount: number;
  paceReadiness: PaceReadiness[];
  currentReaders: CatalogCurrentReader[];
};

export type PaceReadiness = {
  paceSize: number;
  completedSteps: number;
  expectedSteps: number | null;
  percent: number | null;
};

export type CatalogCurrentReader = {
  batchName: string;
  paceGroupName: string;
  minPages: number;
  maxPages: number;
};

export type CatalogSlotGroup = {
  slot: number;
  book: CatalogBookItem;
};

export type PaginatedCatalogResult = {
  slots: CatalogSlotGroup[];
  books: CatalogBookItem[];
  pagination: {
    page: number;
    /** Slots per page (alias of limit). */
    pageSize: number;
    limit: number;
    totalSlots: number;
    totalBooks: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
};

export async function getCatalog(
  input?: GetCatalogInput,
): Promise<ActionResult<PaginatedCatalogResult>> {
  const parsed = getCatalogSchema.safeParse(input ?? {});
  if (!parsed.success) {
    return { ok: false, errors: zodErrorToFieldErrors(parsed.error) };
  }

  const { page, limit, pageSize } = parsed.data;
  const offset = (page - 1) * limit;
  const [stats] = await db
    .select({
      totalBooks: count(books.id),
      totalSlots: countDistinct(catalogSlots.id),
    })
    .from(catalogSlots)
    .innerJoin(books, eq(books.catalogSlotId, catalogSlots.id))
    .where(eq(catalogSlots.archived, false));

  const totalBooks = Number(stats?.totalBooks ?? 0);
  const totalSlots = Number(stats?.totalSlots ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalSlots / limit));
  const pagination = {
    page,
    pageSize,
    limit,
    totalSlots,
    totalBooks,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };

  if (totalSlots === 0) {
    return {
      ok: true,
      data: {
        slots: [],
        books: [],
        pagination: {
          ...pagination,
          totalSlots: 0,
          totalBooks: 0,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      },
    };
  }

  const pageSlotRows = await db
    .select({
      id: catalogSlots.id,
      sequenceOrder: catalogSlots.sequenceOrder,
    })
    .from(catalogSlots)
    .innerJoin(books, eq(books.catalogSlotId, catalogSlots.id))
    .where(eq(catalogSlots.archived, false))
    .orderBy(asc(catalogSlots.sequenceOrder))
    .limit(limit)
    .offset(offset);
  const slotIds = pageSlotRows.map((row) => row.id);
  const orderBySlotId = new Map(
    pageSlotRows.map((row) => [row.id, row.sequenceOrder]),
  ); // why we agin order by sequence order we alredy order it 

  const curriculumStepCounts = await db
    .select({
      catalogSlotId: curriculumSteps.catalogSlotId,
      paceSize: curriculumSteps.paceSize,
      count: count(curriculumSteps.id),
      completedSteps: countDistinct(curriculumSteps.stepNumber),
    })
    .from(curriculumSteps)
    .where(inArray(curriculumSteps.catalogSlotId, slotIds))
    .groupBy(curriculumSteps.catalogSlotId, curriculumSteps.paceSize);
  const countsBySlotAndPace = new Map<string, Map<number, number>>();
  const tasksCountBySlot = new Map<string, number>();
  for (const row of curriculumStepCounts) {
    const paceCounts =
      countsBySlotAndPace.get(row.catalogSlotId) ?? new Map<number, number>();
    paceCounts.set(row.paceSize, Number(row.completedSteps));
    countsBySlotAndPace.set(row.catalogSlotId, paceCounts);
    tasksCountBySlot.set(
      row.catalogSlotId,
      (tasksCountBySlot.get(row.catalogSlotId) ?? 0) + Number(row.count),
    );
  }

  const activeReaders = await db
    .selectDistinct({
      catalogSlotId: paceGroups.activeCatalogSlotId,
      batchName: batches.name,
      paceGroupName: paceGroups.name,
      minPages: paceGroups.minPages,
      maxPages: paceGroups.maxPages,
    })
    .from(paceGroups)
    .innerJoin(batches, eq(batches.id, paceGroups.batchId))
    .innerJoin(
      paceGroupMemberships,
      and(
        eq(paceGroupMemberships.paceGroupId, paceGroups.id),
        eq(paceGroupMemberships.status, 'active'),
      ),
    )
    .innerJoin(
      batchMemberships,
      and(
        eq(batchMemberships.batchId, paceGroups.batchId),
        eq(batchMemberships.profileId, paceGroupMemberships.profileId),
        inArray(batchMemberships.status, ['active', 'grace']),
      ),
    )
    .where(
      and(
        inArray(paceGroups.activeCatalogSlotId, slotIds),
        eq(paceGroups.archived, false),
      ),
    );
  const readersBySlot = new Map<string, CatalogCurrentReader[]>();
  for (const reader of activeReaders) {
    const readers = readersBySlot.get(reader.catalogSlotId) ?? [];
    readers.push({
      batchName: reader.batchName,
      paceGroupName: reader.paceGroupName,
      minPages: reader.minPages,
      maxPages: reader.maxPages,
    });
    readersBySlot.set(reader.catalogSlotId, readers);
  }

  const rows = slotIds.length
    ? await db
        .select({
          id: books.id,
          catalogSlotId: books.catalogSlotId,
          title: books.title,
          author: books.author,
          coverUrl: books.coverUrl,
          summary: books.summary,
          pageCount: books.pageCount,
          createdAt: books.createdAt,
          updatedAt: books.updatedAt,
        })
        .from(books)
        .where(inArray(books.catalogSlotId, slotIds))
    : [];
  const booksBySlot = new Map<string, CatalogBookItem>();
  const slotIdByBookId = new Map(
    rows.map((book) => [book.id, book.catalogSlotId]),
  );
  const formattedBooks = rows.map((book) => {
    const countsByPace = countsBySlotAndPace.get(book.catalogSlotId);
    const paceReadiness = [5, 10, 20, 40].map((paceSize) => {
      const completedSteps = countsByPace?.get(paceSize) ?? 0;
      const expectedSteps =
        book.pageCount && book.pageCount > 0
          ? Math.ceil(book.pageCount / paceSize)
          : null;

      return {
        paceSize,
        completedSteps,
        expectedSteps,
        percent:
          expectedSteps === null
            ? null
            : Math.min(100, Math.round((completedSteps / expectedSteps) * 100)),
      };
    });

    return {
      id: book.id,
      catalogSlotId: book.catalogSlotId,
      title: book.title,
      author: book.author,
      coverUrl: book.coverUrl,
      summary: book.summary,
      pageCount: book.pageCount,
      sequenceOrder: orderBySlotId.get(book.catalogSlotId) ?? 0,
      createdAt: book.createdAt,
      updatedAt: book.updatedAt,
      tasksCount: tasksCountBySlot.get(book.catalogSlotId) ?? 0,
      paceReadiness,
      currentReaders: readersBySlot.get(book.catalogSlotId) ?? [],
    };
  });
  for (const book of formattedBooks) {
    const slotId = slotIdByBookId.get(book.id);
    if (slotId) booksBySlot.set(slotId, book);
  }

  const slots = pageSlotRows.map((slot) => {
    const book = booksBySlot.get(slot.id);
    if (!book) {
      throw new Error(`Catalog slot ${slot.sequenceOrder} has no book.`);
    }
    return { slot: slot.sequenceOrder, book };
  });

  return {
    ok: true,
    data: {
      slots,
      books: formattedBooks.sort((a, b) => a.sequenceOrder - b.sequenceOrder),
      pagination,
    },
  };
}

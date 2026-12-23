import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchDailyTasks,
  batchMemberships,
  bookReflections,
  books,
  catalogSlots,
  curriculumSteps,
  memberSlotEditions,
  paceGroupMemberships,
  paceGroups,
  type BookReflectionSource,
  type BookReflectionVisibility,
} from '@/db/schema';
import type { DbOrTx } from '@/lib/services/membership';
import {
  REFLECTION_LIMITS,
  type ReflectionHistoryQuery,
} from '@/lib/validations/reflections';

import { ReflectionError } from './errors';

/**
 * Fail-closed batch membership statuses permitted to write reflections.
 * NOTE: `grace` is intentionally excluded until confirmed by the project administrator.
 */
export const REFLECTION_ALLOWED_BATCH_STATUSES = ['active'] as const;

export type MemberReflectionContext = {
  batchId: string;
  paceGroupId: string;
  paceGroupMembershipId: string;
  activeCatalogSlotId: string;
};

export type EligibleReflectionBook = {
  id: string;
  title: string;
  author: string | null;
  coverUrl: string | null;
  catalogSlotId: string;
  sequenceOrder: number;
  isCurrent: boolean;
};

export type MemberReflectionHistoryItem = {
  id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string | null;
  paceGroupName: string | null;
  title: string | null;
  content: string;
  visibility: BookReflectionVisibility;
  source: BookReflectionSource;
  postedAt: Date;
  createdAt: Date;
};

export type MemberReflectionBookOption = {
  id: string;
  title: string;
};

export type MemberReflectionHistoryResult = {
  items: MemberReflectionHistoryItem[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
};

export async function resolveMemberReflectionContext(
  profileId: string,
  executor: DbOrTx = db,
): Promise<MemberReflectionContext> {
  const activeMembership = await executor.query.batchMemberships.findFirst({
    where: and(
      eq(batchMemberships.profileId, profileId),
      inArray(batchMemberships.status, [...REFLECTION_ALLOWED_BATCH_STATUSES]),
    ),
  });

  if (!activeMembership) {
    throw new ReflectionError(
      'NO_ACTIVE_BATCH',
      'You need an active batch membership to write reflections.',
    );
  }

  const groupMembership = await executor.query.paceGroupMemberships.findFirst({
    where: and(
      eq(paceGroupMemberships.profileId, profileId),
      eq(paceGroupMemberships.batchId, activeMembership.batchId),
      eq(paceGroupMemberships.status, 'active'),
    ),
  });

  if (!groupMembership) {
    throw new ReflectionError(
      'NO_ACTIVE_PACE_GROUP',
      'You need an active pace group placement to write reflections.',
    );
  }

  const paceGroup = await executor.query.paceGroups.findFirst({
    where: and(
      eq(paceGroups.id, groupMembership.paceGroupId),
      eq(paceGroups.batchId, activeMembership.batchId),
      eq(paceGroups.archived, false),
    ),
  });

  if (!paceGroup) {
    throw new ReflectionError(
      'NO_ACTIVE_PACE_GROUP',
      'Your pace group is not active in this batch.',
    );
  }

  return {
    batchId: activeMembership.batchId,
    paceGroupId: paceGroup.id,
    paceGroupMembershipId: groupMembership.id,
    activeCatalogSlotId: paceGroup.activeCatalogSlotId,
  };
}

/**
 * Option B: returns books currently assigned to or previously published for
 * the member's active pace group, honoring any member_slot_editions override.
 */
export async function listMemberEligibleBooksForContext(
  context: MemberReflectionContext,
  executor: DbOrTx = db,
): Promise<EligibleReflectionBook[]> {
  const publishedTaskSlots = await executor
    .select({ catalogSlotId: curriculumSteps.catalogSlotId })
    .from(batchDailyTasks)
    .innerJoin(
      curriculumSteps,
      eq(batchDailyTasks.curriculumStepId, curriculumSteps.id),
    )
    .where(
      and(
        eq(batchDailyTasks.paceGroupId, context.paceGroupId),
        eq(batchDailyTasks.publicationStatus, 'published'),
      ),
    );

  const slotIds = Array.from(
    new Set([
      context.activeCatalogSlotId,
      ...publishedTaskSlots.map((row) => row.catalogSlotId),
    ]),
  );

  if (slotIds.length === 0) {
    return [];
  }

  const [candidateBooks, editionOverrides] = await Promise.all([
    executor
      .select({
        id: books.id,
        title: books.title,
        author: books.author,
        coverUrl: books.coverUrl,
        catalogSlotId: books.catalogSlotId,
        sequenceOrder: catalogSlots.sequenceOrder,
      })
      .from(books)
      .innerJoin(catalogSlots, eq(books.catalogSlotId, catalogSlots.id))
      .where(inArray(books.catalogSlotId, slotIds))
      .orderBy(asc(catalogSlots.sequenceOrder)),
    executor
      .select({
        catalogSlotId: memberSlotEditions.catalogSlotId,
        bookId: memberSlotEditions.bookId,
      })
      .from(memberSlotEditions)
      .where(
        and(
          eq(
            memberSlotEditions.paceGroupMembershipId,
            context.paceGroupMembershipId,
          ),
          inArray(memberSlotEditions.catalogSlotId, slotIds),
        ),
      ),
  ]);

  const overrideBySlot = new Map(
    editionOverrides.map((row) => [row.catalogSlotId, row.bookId]),
  );

  const selectedBySlot = new Map<string, EligibleReflectionBook>();
  for (const book of candidateBooks) {
    const preferredBookId = overrideBySlot.get(book.catalogSlotId);
    const isPreferred = preferredBookId
      ? book.id === preferredBookId
      : !selectedBySlot.has(book.catalogSlotId);

    if (isPreferred) {
      selectedBySlot.set(book.catalogSlotId, {
        ...book,
        isCurrent: book.catalogSlotId === context.activeCatalogSlotId,
      });
    }
  }

  return Array.from(selectedBySlot.values()).sort(
    (a, b) => a.sequenceOrder - b.sequenceOrder,
  );
}

export async function listMemberEligibleBooks(
  profileId: string,
  executor: DbOrTx = db,
): Promise<EligibleReflectionBook[]> {
  const context = await resolveMemberReflectionContext(profileId, executor);
  return listMemberEligibleBooksForContext(context, executor);
}

export async function listMemberReflections(
  profileId: string,
  query: Partial<ReflectionHistoryQuery> = {},
  executor: DbOrTx = db,
): Promise<MemberReflectionHistoryResult> {
  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const limit = Math.min(
    REFLECTION_LIMITS.MAX_HISTORY_LIMIT,
    Math.max(
      1,
      Math.trunc(query.limit ?? REFLECTION_LIMITS.DEFAULT_HISTORY_LIMIT),
    ),
  );
  const offset = (page - 1) * limit;

  const conditions = [eq(bookReflections.profileId, profileId)];
  if (query.visibility && query.visibility !== 'all') {
    conditions.push(eq(bookReflections.visibility, query.visibility));
  }
  if (query.bookId) {
    conditions.push(eq(bookReflections.bookId, query.bookId));
  }

  const whereClause = and(...conditions);

  const [items, countRows] = await Promise.all([
    executor
      .select({
        id: bookReflections.id,
        bookId: bookReflections.bookId,
        bookTitle: books.title,
        bookAuthor: books.author,
        paceGroupName: paceGroups.name,
        title: bookReflections.title,
        content: bookReflections.content,
        visibility: bookReflections.visibility,
        source: bookReflections.source,
        postedAt: bookReflections.postedAt,
        createdAt: bookReflections.createdAt,
      })
      .from(bookReflections)
      .innerJoin(books, eq(bookReflections.bookId, books.id))
      .leftJoin(paceGroups, eq(bookReflections.paceGroupId, paceGroups.id))
      .where(whereClause)
      .orderBy(desc(bookReflections.postedAt), desc(bookReflections.createdAt))
      .limit(limit)
      .offset(offset),
    executor
      .select({ totalCount: count() })
      .from(bookReflections)
      .where(whereClause),
  ]);

  const totalCount = Number(countRows[0]?.totalCount ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));

  return {
    items,
    totalCount,
    page,
    limit,
    totalPages,
    hasMore: page * limit < totalCount,
  };
}

export async function listMemberReflectionBookOptions(
  profileId: string,
  executor: DbOrTx = db,
): Promise<MemberReflectionBookOption[]> {
  return executor
    .selectDistinct({
      id: books.id,
      title: books.title,
    })
    .from(bookReflections)
    .innerJoin(books, eq(bookReflections.bookId, books.id))
    .where(eq(bookReflections.profileId, profileId))
    .orderBy(asc(books.title));
}

import type { CurrentUser } from '@/lib/auth/session';
import { alias } from 'drizzle-orm/pg-core';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { books, catalogSlots, paceGroups } from '@/db/schema';
import { getAdminApplications } from '@/lib/services/application/application-status';
import { getBatchDetail } from '@/lib/services/batches/batch-detail';
import { listPaceAdminAssignments } from '@/lib/services/pace-groups/pace-admin-assignment';
import { listPaceGroupsForBatch } from '@/lib/services/pace-groups/pace-group';
import { getBatchPlacementStats } from '@/lib/services/pace-groups/placement';

export async function getPaceGroupBookStatus(batchId: string) {
  const startingSlots = alias(catalogSlots, 'starting_slots');
  const currentSlots = alias(catalogSlots, 'current_slots');
  const startingBooks = alias(books, 'starting_books');
  const currentBooks = alias(books, 'current_books');

  return db
    .select({
      paceGroupId: paceGroups.id,
      startingBookTitle: startingBooks.title,
      startingBookSlot: startingSlots.sequenceOrder,
      currentBookTitle: currentBooks.title,
      currentBookSlot: currentSlots.sequenceOrder,
    })
    .from(paceGroups)
    .leftJoin(startingSlots, eq(startingSlots.sequenceOrder, 1))
    .leftJoin(startingBooks, eq(startingBooks.catalogSlotId, startingSlots.id))
    .leftJoin(currentSlots, eq(currentSlots.id, paceGroups.activeCatalogSlotId))
    .leftJoin(currentBooks, eq(currentBooks.catalogSlotId, currentSlots.id))
    .where(eq(paceGroups.batchId, batchId));
}

export async function getBatchOverviewData(
  batchId: string,
  currentUser: CurrentUser,
) {
  const [batch, applications, rawGroups, placementStats, bookStatuses] =
    await Promise.all([
      getBatchDetail(batchId),
      getAdminApplications(batchId, currentUser),
      listPaceGroupsForBatch({ batchId, includeArchived: true }),
      getBatchPlacementStats(batchId),
      getPaceGroupBookStatus(batchId),
    ]);
  const bookStatusByGroup = new Map(
    bookStatuses.map(({ paceGroupId, ...status }) => [paceGroupId, status]),
  );

  const groups = await Promise.all(
    rawGroups.map(async (group) => ({
      ...group,
      ...bookStatusByGroup.get(group.id),
      admins: await listPaceAdminAssignments({ paceGroupId: group.id }),
    })),
  );

  return { batch, applications, groups, placementStats };
}

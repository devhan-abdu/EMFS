import { and, asc, count, eq, ne, sql } from 'drizzle-orm';
import { db } from '@/db';
import { books, catalogSlots, paceGroups, batches } from '@/db/schema';
import { isUniqueConstraintViolation } from '@/lib/services/database-errors';
import type { DbTransaction } from '@/lib/services/membership';
import type {
  CreatePaceGroupInput,
  UpdatePaceGroupInput,
  ArchivePaceGroupInput,
  ListPaceGroupsInput,
} from '@/lib/validations/pace-group';

export type PaceGroupErrorCode =
  | 'BATCH_NOT_FOUND'
  | 'PACE_GROUP_NOT_FOUND'
  | 'PLANNED_COUNT_EXCEEDED'
  | 'CATALOG_NOT_CONFIGURED'
  | 'ALREADY_ARCHIVED'
  | 'ALREADY_ACTIVE'
  | 'INVALID_PACE_RANGE'
  | 'DUPLICATE_NAME';

export class PaceGroupError extends Error {
  code: PaceGroupErrorCode;
  constructor(code: PaceGroupErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'PaceGroupError';
  }
}

const PACE_GROUP_NAME_UNIQUE_INDEX = 'pace_groups_batch_name_lower_unique_idx';
const DUPLICATE_PACE_GROUP_NAME_MESSAGE =
  'A pace group with this name already exists in this batch. Please choose a different name.';

export type PaceGroupRow = {
  id: string;
  batchId: string;
  name: string;
  minPages: number;
  maxPages: number;
  archived: boolean;
};

const PACE_GROUP_RETURNING = {
  id: paceGroups.id,
  batchId: paceGroups.batchId,
  name: paceGroups.name,
  minPages: paceGroups.minPages,
  maxPages: paceGroups.maxPages,
  archived: paceGroups.archived,
};

export async function getPaceGroupById(paceGroupId: string) {
  const [existing] = await db
    .select()
    .from(paceGroups)
    .where(eq(paceGroups.id, paceGroupId))
    .limit(1);
  return existing ?? null;
}

export async function createPaceGroup(
  input: CreatePaceGroupInput,
): Promise<PaceGroupRow> {
  return db.transaction((tx) => createPaceGroupInTransaction(tx, input));
}

export async function createPaceGroupInTransaction(
  tx: DbTransaction,
  input: CreatePaceGroupInput,
): Promise<PaceGroupRow> {
  const { batchId, name, minPages, maxPages, overridePlannedCount } = input;

  if (minPages > maxPages) {
    throw new PaceGroupError(
      'INVALID_PACE_RANGE',
      'Minimum pages cannot exceed maximum pages.',
    );
  }

  const [batch] = await tx
    .select({
      id: batches.id,
      paceGroupCount: batches.paceGroupCount,
      readingDays: batches.readingDays,
      attendanceDay: batches.attendanceDay,
      attendanceTime: batches.attendanceTime,
    })
    .from(batches)
    .where(eq(batches.id, batchId))
    .limit(1);

  if (!batch) {
    throw new PaceGroupError('BATCH_NOT_FOUND', 'Batch not found.');
  }

  const [existingGroup] = await tx
    .select({ id: paceGroups.id })
    .from(paceGroups)
    .where(
      and(
        eq(paceGroups.batchId, batchId),
        sql`lower(btrim(${paceGroups.name})) = lower(btrim(${name.trim()}))`,
      ),
    )
    .limit(1);

  if (existingGroup) {
    throw new PaceGroupError(
      'DUPLICATE_NAME',
      DUPLICATE_PACE_GROUP_NAME_MESSAGE,
    );
  }

  const [initialSlot] = await tx
    .select({ id: catalogSlots.id })
    .from(catalogSlots)
    .where(eq(catalogSlots.sequenceOrder, 1))
    .limit(1);

  if (!initialSlot) {
    throw new PaceGroupError(
      'CATALOG_NOT_CONFIGURED',
      'Add a catalog slot 1 before creating pace groups.',
    );
  }

  const [initialBook] = await tx
    .select({ id: books.id })
    .from(books)
    .where(eq(books.catalogSlotId, initialSlot.id))
    .limit(1);

  if (!initialBook) {
    throw new PaceGroupError(
      'CATALOG_NOT_CONFIGURED',
      'Add a book to catalog slot 1 before creating pace groups.',
    );
  }

  if (!overridePlannedCount) {
    const [{ existingCount }] = await tx
      .select({ existingCount: count() })
      .from(paceGroups)
      .where(
        and(eq(paceGroups.batchId, batchId), eq(paceGroups.archived, false)),
      );

    if (Number(existingCount) >= batch.paceGroupCount) {
      throw new PaceGroupError(
        'PLANNED_COUNT_EXCEEDED',
        `This batch planned for ${batch.paceGroupCount} pace group(s). Pass overridePlannedCount to add more.`,
      );
    }
  }

  let created: PaceGroupRow | undefined;
  try {
    [created] = await tx
      .insert(paceGroups)
      .values({
        batchId,
        name: name.trim(),
        minPages,
        maxPages,
        readingDays: batch.readingDays,
        attendanceDay: batch.attendanceDay,
        attendanceTime: batch.attendanceTime,
        activeCatalogSlotId: initialSlot.id,
      })
      .returning(PACE_GROUP_RETURNING);
  } catch (error) {
    if (isUniqueConstraintViolation(error, PACE_GROUP_NAME_UNIQUE_INDEX)) {
      throw new PaceGroupError(
        'DUPLICATE_NAME',
        DUPLICATE_PACE_GROUP_NAME_MESSAGE,
      );
    }
    throw error;
  }

  return created;
}

export async function updatePaceGroup(
  input: UpdatePaceGroupInput,
): Promise<PaceGroupRow> {
  const { paceGroupId, name, minPages, maxPages } = input;

  const existing = await getPaceGroupById(paceGroupId);
  if (!existing) {
    throw new PaceGroupError('PACE_GROUP_NOT_FOUND', 'Pace group not found.');
  }

  const nextMinPages = minPages ?? existing.minPages;
  const nextMaxPages = maxPages ?? existing.maxPages;
  if (nextMinPages > nextMaxPages) {
    throw new PaceGroupError(
      'INVALID_PACE_RANGE',
      'Minimum pages cannot exceed maximum pages.',
    );
  }

  if (name !== undefined) {
    const [existingGroup] = await db
      .select({ id: paceGroups.id })
      .from(paceGroups)
      .where(
        and(
          eq(paceGroups.batchId, existing.batchId),
          ne(paceGroups.id, paceGroupId),
          sql`lower(btrim(${paceGroups.name})) = lower(btrim(${name.trim()}))`,
        ),
      )
      .limit(1);

    if (existingGroup) {
      throw new PaceGroupError(
        'DUPLICATE_NAME',
        DUPLICATE_PACE_GROUP_NAME_MESSAGE,
      );
    }
  }

  try {
    const [updated] = await db
      .update(paceGroups)
      .set({
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(minPages !== undefined ? { minPages } : {}),
        ...(maxPages !== undefined ? { maxPages } : {}),
        updatedAt: new Date(),
      })
      .where(eq(paceGroups.id, paceGroupId))
      .returning(PACE_GROUP_RETURNING);

    return updated;
  } catch (error) {
    if (isUniqueConstraintViolation(error, PACE_GROUP_NAME_UNIQUE_INDEX)) {
      throw new PaceGroupError(
        'DUPLICATE_NAME',
        DUPLICATE_PACE_GROUP_NAME_MESSAGE,
      );
    }
    throw error;
  }
}

export async function archivePaceGroup(
  input: ArchivePaceGroupInput,
): Promise<PaceGroupRow> {
  const { paceGroupId } = input;

  const existing = await getPaceGroupById(paceGroupId);
  if (!existing) {
    throw new PaceGroupError('PACE_GROUP_NOT_FOUND', 'Pace group not found.');
  }

  if (existing.archived) {
    throw new PaceGroupError(
      'ALREADY_ARCHIVED',
      'Pace group is already archived.',
    );
  }

  const [updated] = await db
    .update(paceGroups)
    .set({ archived: true, archivedAt: new Date(), updatedAt: new Date() })
    .where(eq(paceGroups.id, paceGroupId))
    .returning(PACE_GROUP_RETURNING);

  return updated;
}

export async function reactivatePaceGroup(
  input: ArchivePaceGroupInput,
): Promise<PaceGroupRow> {
  const { paceGroupId } = input;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: paceGroups.id,
        batchId: paceGroups.batchId,
        archived: paceGroups.archived,
      })
      .from(paceGroups)
      .where(eq(paceGroups.id, paceGroupId))
      .limit(1)
      .for('update');

    if (!existing) {
      throw new PaceGroupError('PACE_GROUP_NOT_FOUND', 'Pace group not found.');
    }

    if (!existing.archived) {
      throw new PaceGroupError(
        'ALREADY_ACTIVE',
        'Pace group is already active.',
      );
    }

    const [batch] = await tx
      .select({ paceGroupCount: batches.paceGroupCount })
      .from(batches)
      .where(eq(batches.id, existing.batchId))
      .limit(1)
      .for('update');

    if (!batch) {
      throw new PaceGroupError('BATCH_NOT_FOUND', 'Batch not found.');
    }

    const [{ existingCount }] = await tx
      .select({ existingCount: count() })
      .from(paceGroups)
      .where(
        and(
          eq(paceGroups.batchId, existing.batchId),
          eq(paceGroups.archived, false),
        ),
      );

    if (Number(existingCount) >= batch.paceGroupCount) {
      throw new PaceGroupError(
        'PLANNED_COUNT_EXCEEDED',
        `Cannot reactivate this group because the batch plan allows ${batch.paceGroupCount} active pace group(s).`,
      );
    }

    const [updated] = await tx
      .update(paceGroups)
      .set({ archived: false, archivedAt: null, updatedAt: new Date() })
      .where(eq(paceGroups.id, paceGroupId))
      .returning(PACE_GROUP_RETURNING);

    return updated;
  });
}

export async function listPaceGroupsForBatch(
  input: ListPaceGroupsInput,
): Promise<PaceGroupRow[]> {
  const { batchId, includeArchived } = input;

  return db
    .select(PACE_GROUP_RETURNING)
    .from(paceGroups)
    .where(
      includeArchived
        ? eq(paceGroups.batchId, batchId)
        : and(eq(paceGroups.batchId, batchId), eq(paceGroups.archived, false)),
    )
    .orderBy(asc(paceGroups.createdAt));
}

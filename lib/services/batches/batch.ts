import { and, count, eq, inArray, ne, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  batches,
  batchAdmins,
  batchMemberships,
  paceGroups,
  profiles,
  telegramChats,
  user,
} from '@/db/schema';
import { isUniqueConstraintViolation } from '@/lib/services/database-errors';
import type { CreateBatchInput } from '@/lib/validations/batch';

const BATCH_NAME_UNIQUE_INDEX = 'batches_name_lower_unique_idx';
const DUPLICATE_BATCH_NAME_MESSAGE =
  'A batch with this name already exists. Please choose a different name.';

export type Batch = typeof batches.$inferSelect;
export type NewBatch = typeof batches.$inferInsert;

export type DbClient = typeof db;
export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbOrTx = DbClient | DbTransaction;

export type BatchErrorCode =
  | 'UNAUTHORIZED'
  | 'INVALID_INPUT'
  | 'ADMIN_NOT_FOUND'
  | 'INVALID_ADMIN_ROLE'
  | 'TRANSACTION_FAILED'
  | 'BATCH_NOT_FOUND'
  | 'NO_BATCH_ADMIN'
  | 'NO_PACE_GROUP'
  | 'BATCH_FULL'
  | 'TELEGRAM_NOT_CONNECTED'
  | 'DUPLICATE_NAME';

export const CAPACITY_STATUSES = ['approved', 'active'] as const;

export class BatchError extends Error {
  code: BatchErrorCode;
  constructor(code: BatchErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = 'BatchError';
  }
}

export type CreateBatchResult = {
  batch: Batch;
  assignedAdminIds: string[];
};

/**
 * Creates a fully configured not-yet-open batch and assigns one or more batch
 * admins inside a single database transaction.
 *
 * At least one admin must be provided; there is no upper limit.
 * If admin assignment fails, the entire batch creation rolls back.
 */
export async function createBatch(
  creatorProfileId: string,
  input: CreateBatchInput,
  executor: DbOrTx = db,
): Promise<CreateBatchResult> {
  const candidateAdminIds =
    input.adminIds && input.adminIds.length > 0
      ? Array.from(new Set(input.adminIds))
      : [creatorProfileId];

  if (candidateAdminIds.length < 1) {
    throw new BatchError(
      'INVALID_INPUT',
      'At least one batch admin must be assigned.',
    );
  }

  const formattedStartDate =
    input.startDate instanceof Date
      ? input.startDate.toISOString().split('T')[0]
      : String(input.startDate);

  try {
    return await executor.transaction(async (tx) => {
      const existingProfiles = await tx
        .select({ id: profiles.id })
        .from(profiles)
        .where(inArray(profiles.id, candidateAdminIds));

      if (existingProfiles.length !== candidateAdminIds.length) {
        const foundIds = new Set(existingProfiles.map((p) => p.id));
        const missingIds = candidateAdminIds.filter((id) => !foundIds.has(id));

        throw new BatchError(
          'ADMIN_NOT_FOUND',
          `Admin profile(s) not found: ${missingIds.join(', ')}`,
        );
      }

      const [existingBatch] = await tx
        .select({ id: batches.id })
        .from(batches)
        .where(
          sql`lower(btrim(${batches.name})) = lower(btrim(${input.name.trim()}))`,
        );

      if (existingBatch) {
        throw new BatchError('DUPLICATE_NAME', DUPLICATE_BATCH_NAME_MESSAGE);
      }

      const [newBatch] = await tx
        .insert(batches)
        .values({
          name: input.name.trim(),
          maxMembers: input.maxMembers,
          paceGroupCount: input.paceGroupCount,
          registrationOpen: false,
          autoApprove: true,
          startDate: formattedStartDate,
          readingDays: input.readingDays,
          attendanceDay: input.attendanceDay,
          attendanceTime: input.attendanceTime,
          telegramTopicSyncMode: input.telegramTopicSyncMode,
          createdBy: creatorProfileId,
        })
        .returning();

      if (!newBatch) {
        throw new BatchError(
          'TRANSACTION_FAILED',
          'Failed to create batch record.',
        );
      }

      for (const adminId of candidateAdminIds) {
        await tx.insert(batchAdmins).values({
          batchId: newBatch.id,
          profileId: adminId,
        });
      }

      return {
        batch: newBatch,
        assignedAdminIds: candidateAdminIds,
      };
    });
  } catch (error) {
    if (isUniqueConstraintViolation(error, BATCH_NAME_UNIQUE_INDEX)) {
      throw new BatchError('DUPLICATE_NAME', DUPLICATE_BATCH_NAME_MESSAGE);
    }

    if (error instanceof BatchError) {
      throw error;
    }

    console.error('[createBatch] Failed:', error);

    throw new BatchError(
      'TRANSACTION_FAILED',
      'Unable to create the batch. Please check your information and try again.',
    );
  }
}
export async function updateBatch(
  creatorProfileId: string,
  input: CreateBatchInput,
  executor: DbOrTx = db,
): Promise<CreateBatchResult> {
  // Determine admin profile IDs to assign (at least 1; no upper limit)
  const candidateAdminIds =
    input.adminIds && input.adminIds.length > 0
      ? Array.from(new Set(input.adminIds))
      : [creatorProfileId];

  if (candidateAdminIds.length < 1) {
    throw new BatchError(
      'INVALID_INPUT',
      'At least one batch admin must be assigned.',
    );
  }

  const formattedStartDate =
    input.startDate instanceof Date
      ? input.startDate.toISOString().split('T')[0]
      : String(input.startDate);

  return executor.transaction(async (tx) => {
    // Verify all candidate admin profiles exist and have allowed roles
    const existingProfiles = await tx
      .select({ id: profiles.id })
      .from(profiles)
      .where(inArray(profiles.id, candidateAdminIds));

    if (existingProfiles.length !== candidateAdminIds.length) {
      const foundIds = new Set(existingProfiles.map((p) => p.id));
      const missingIds = candidateAdminIds.filter((id) => !foundIds.has(id));
      throw new BatchError(
        'ADMIN_NOT_FOUND',
        `Admin profile(s) not found: ${missingIds.join(', ')}`,
      );
    }

    const nameCondition = sql`lower(btrim(${batches.name})) = lower(btrim(${input.name.trim()}))`;
    const [existingBatch] = await tx
      .select({ id: batches.id })
      .from(batches)
      .where(
        input.id ? and(nameCondition, ne(batches.id, input.id)) : nameCondition,
      );

    if (existingBatch) {
      throw new BatchError('DUPLICATE_NAME', DUPLICATE_BATCH_NAME_MESSAGE);
    }

    let newBatch: Batch | undefined;
    try {
      [newBatch] = await tx
        .insert(batches)
        .values({
          ...(input.id ? { id: input.id } : {}),
          name: input.name.trim(),
          maxMembers: input.maxMembers,
          paceGroupCount: input.paceGroupCount,
          registrationOpen: false,
          autoApprove: true,
          startDate: formattedStartDate,
          readingDays: input.readingDays,
          attendanceDay: input.attendanceDay,
          attendanceTime: input.attendanceTime,
          telegramTopicSyncMode: input.telegramTopicSyncMode,
          createdBy: creatorProfileId,
        })
        .onConflictDoUpdate({
          target: [batches.id],
          set: {
            name: input.name.trim(),
            maxMembers: input.maxMembers,
            paceGroupCount: input.paceGroupCount,
            autoApprove: true,
            startDate: formattedStartDate,
            readingDays: input.readingDays,
            attendanceDay: input.attendanceDay,
            attendanceTime: input.attendanceTime,
            telegramTopicSyncMode: input.telegramTopicSyncMode,
          },
        })
        .returning();
    } catch (error) {
      if (isUniqueConstraintViolation(error, BATCH_NAME_UNIQUE_INDEX)) {
        throw new BatchError('DUPLICATE_NAME', DUPLICATE_BATCH_NAME_MESSAGE);
      }
      throw error;
    }

    if (!newBatch) {
      throw new BatchError(
        'TRANSACTION_FAILED',
        'Failed to create batch record.',
      );
    }

    await tx.delete(batchAdmins).where(eq(batchAdmins.batchId, newBatch.id));
    for (const adminId of candidateAdminIds) {
      await tx.insert(batchAdmins).values({
        batchId: newBatch.id,
        profileId: adminId,
      });
    }

    return {
      batch: newBatch,
      assignedAdminIds: candidateAdminIds,
    };
  });
}
export type AdminOption = {
  profileId: string;
  displayName: string;
  email: string;
  previouslyAssigned: boolean;
};

export async function getEligibleBatchAdmins(
  executor: DbOrTx = db,
): Promise<AdminOption[]> {
  const [eligible, assigned] = await Promise.all([
    executor
      .select({
        profileId: profiles.id,
        firstName: profiles.firstName,
        fatherName: profiles.fatherName,
        grandfatherName: profiles.grandfatherName,
        email: user.email,
      })
      .from(profiles)
      .innerJoin(user, eq(profiles.authUserId, user.id))
      .orderBy(profiles.firstName, profiles.fatherName),
    executor
      .selectDistinct({ profileId: batchAdmins.profileId })
      .from(batchAdmins),
  ]);

  const previouslyAssignedIds = new Set(assigned.map((a) => a.profileId));

  return eligible.map((a) => ({
    profileId: a.profileId,
    displayName: [a.firstName, a.fatherName, a.grandfatherName]
      .filter(Boolean)
      .join(' '),
    email: a.email,
    previouslyAssigned: previouslyAssignedIds.has(a.profileId),
  }));
}

/**
 * Validates whether a batch satisfies the gate requirements to open registration.
 *
 * Requirements:
 * 1. Condition 1: The batch has at least one assigned batch admin (NO_BATCH_ADMIN).
 * 2. Condition 2: The batch contains at least one non-archived pace group (NO_PACE_GROUP).
 * 3. Condition 3: The batch is currently under its maximum capacity limit (BATCH_FULL).
 */
export async function validateBatchRegistrationGate(
  batchId: string,
  executor: DbOrTx = db,
): Promise<void> {
  // Condition 1: At least one assigned batch admin.
  const [adminResult] = await executor
    .select({
      total: count(),
    })
    .from(batchAdmins)
    .where(eq(batchAdmins.batchId, batchId));

  const adminCount = Number(adminResult?.total ?? 0);

  if (adminCount < 1) {
    throw new BatchError('NO_BATCH_ADMIN');
  }

  // Condition 2: At least one non-archived pace group.
  const [paceGroupResult] = await executor
    .select({
      total: count(),
    })
    .from(paceGroups)
    .where(
      and(eq(paceGroups.batchId, batchId), eq(paceGroups.archived, false)),
    );

  const paceGroupCount = Number(paceGroupResult?.total ?? 0);

  if (paceGroupCount < 1) {
    throw new BatchError('NO_PACE_GROUP');
  }

  // Condition 3: Available batch capacity.
  const [memberResult] = await executor
    .select({
      total: count(),
    })
    .from(batchMemberships)
    .where(
      and(
        eq(batchMemberships.batchId, batchId),
        inArray(batchMemberships.status, CAPACITY_STATUSES),
      ),
    );

  const currentMemberCount = Number(memberResult?.total ?? 0);

  // Retrieve maximum capacity.
  const [batch] = await executor
    .select({
      maxMembers: batches.maxMembers,
    })
    .from(batches)
    .where(eq(batches.id, batchId));

  if (!batch) {
    throw new BatchError('BATCH_NOT_FOUND', 'Batch not found.');
  }

  if (currentMemberCount >= batch.maxMembers) {
    throw new BatchError('BATCH_FULL');
  }

  // Condition 4: Active Telegram group connected.
  const [telegramChatResult] = await executor
    .select({
      total: count(),
    })
    .from(telegramChats)
    .where(
      and(
        eq(telegramChats.batchId, batchId),
        eq(telegramChats.status, 'active'),
      ),
    );

  const activeTelegramCount = Number(telegramChatResult?.total ?? 0);

  if (activeTelegramCount < 1) {
    throw new BatchError('TELEGRAM_NOT_CONNECTED');
  }
}

/**
 * Updates batch registration status.
 * If open is true, runs validateBatchRegistrationGate before updating the database.
 */
export async function updateBatchRegistration(
  batchId: string,
  open: boolean,
  executor: DbOrTx = db,
): Promise<Batch> {
  const updateRegistration = async (tx: DbOrTx): Promise<Batch> => {
    // Lock the batch row to coordinate concurrent operations.
    const [batch] = await tx
      .select()
      .from(batches)
      .where(eq(batches.id, batchId))
      .for('update');

    if (!batch) {
      throw new BatchError('BATCH_NOT_FOUND', 'Batch not found.');
    }

    // Validate only when opening registration.
    if (open) {
      await validateBatchRegistrationGate(batchId, tx);
    }

    // Update registration status.
    const [updatedBatch] = await tx
      .update(batches)
      .set({
        registrationOpen: open,
        updatedAt: new Date(),
      })
      .where(eq(batches.id, batchId))
      .returning();

    if (!updatedBatch) {
      throw new BatchError('BATCH_NOT_FOUND', 'Batch not found.');
    }

    return updatedBatch;
  };

  // Reuse an existing transaction instead of creating a nested one.
  if (executor !== db) {
    return updateRegistration(executor);
  }

  // Create a transaction when called independently.
  return db.transaction(updateRegistration);
}

export const toggleBatchRegistration = updateBatchRegistration;

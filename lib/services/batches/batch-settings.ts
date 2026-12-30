import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/db';
import { batches, paceGroups } from '@/db/schema';
import { listBatchBreaks, type BatchBreakWithScope } from './breaks';

export class ScheduleSettingsError extends Error {
  code:
    'BATCH_NOT_FOUND' | 'PACE_GROUP_NOT_FOUND' | 'PACE_GROUP_BATCH_MISMATCH';
  constructor(
    code:
      'BATCH_NOT_FOUND' | 'PACE_GROUP_NOT_FOUND' | 'PACE_GROUP_BATCH_MISMATCH',
    message: string,
  ) {
    super(message);
    this.code = code;
    this.name = 'ScheduleSettingsError';
  }
}

export type ScheduleValues = {
  readingDays: number[];
  attendanceDay: number;
  attendanceTime: string;
  attendanceCloseTime: string;
};

export type PaceGroupScheduleRow = {
  id: string;
  batchId: string;
  name: string;
  readingDays: number[];
  attendanceDay: number;
  attendanceTime: string;
  attendanceCloseTime: string;
};

export type BatchSettingsPageData = {
  batch: {
    id: string;
    name: string;
    readingDays: number[];
    attendanceDay: number;
    attendanceTime: string;
    attendanceCloseTime: string;
  };
  paceGroups: PaceGroupScheduleRow[];
  breaks: BatchBreakWithScope[];
};

export type PaceGroupSettingsPageData = {
  group: {
    id: string;
    name: string;
    batchId: string;
    batchName: string;
    archived: boolean;
    readingDays: number[];
    attendanceDay: number;
    attendanceTime: string;
    attendanceCloseTime: string;
  };
  breaks: BatchBreakWithScope[];
};

/**
 * Loads batch settings, active pace group schedules, and all batch breaks.
 */
export async function getBatchSettingsPageData(
  batchId: string,
): Promise<BatchSettingsPageData | null> {
  const [batch] = await db
    .select({
      id: batches.id,
      name: batches.name,
      readingDays: batches.readingDays,
      attendanceDay: batches.attendanceDay,
      attendanceTime: batches.attendanceTime,
      attendanceCloseTime: batches.attendanceCloseTime,
    })
    .from(batches)
    .where(eq(batches.id, batchId))
    .limit(1);

  if (!batch) return null;

  const [groups, breaks] = await Promise.all([
    db
      .select({
        id: paceGroups.id,
        batchId: paceGroups.batchId,
        name: paceGroups.name,
        readingDays: paceGroups.readingDays,
        attendanceDay: paceGroups.attendanceDay,
        attendanceTime: paceGroups.attendanceTime,
        attendanceCloseTime: paceGroups.attendanceCloseTime,
      })
      .from(paceGroups)
      .where(
        and(eq(paceGroups.batchId, batchId), eq(paceGroups.archived, false)),
      )
      .orderBy(asc(paceGroups.createdAt)),
    listBatchBreaks(batchId),
  ]);

  return {
    batch,
    paceGroups: groups,
    breaks,
  };
}

/**
 * Loads a single pace group's active schedule and breaks applicable to it
 * (whole-batch breaks + this group's breaks). Does NOT return other groups.
 */
export async function getPaceGroupSettingsPageData(
  paceGroupId: string,
): Promise<PaceGroupSettingsPageData | null> {
  const [group] = await db
    .select({
      id: paceGroups.id,
      name: paceGroups.name,
      batchId: batches.id,
      batchName: batches.name,
      archived: paceGroups.archived,
      readingDays: paceGroups.readingDays,
      attendanceDay: paceGroups.attendanceDay,
      attendanceTime: paceGroups.attendanceTime,
      attendanceCloseTime: paceGroups.attendanceCloseTime,
    })
    .from(paceGroups)
    .innerJoin(batches, eq(batches.id, paceGroups.batchId))
    .where(eq(paceGroups.id, paceGroupId))
    .limit(1);

  if (!group) return null;

  const breaks = await listBatchBreaks(group.batchId, group.id);

  return { group, breaks };
}

/**
 * Updates a batch's schedule AND propagates the new schedule to ALL pace groups
 * belonging to that batch inside a single transaction.
 * Does NOT mutate past tasks or attendance records.
 */
export async function updateBatchSchedule(
  batchId: string,
  schedule: ScheduleValues,
) {
  const now = new Date();
  const normalizedDays = Array.from(new Set(schedule.readingDays)).sort(
    (a, b) => a - b,
  );

  return db.transaction(async (tx) => {
    const [updatedBatch] = await tx
      .update(batches)
      .set({
        readingDays: normalizedDays,
        attendanceDay: schedule.attendanceDay,
        attendanceTime: schedule.attendanceTime,
        attendanceCloseTime: schedule.attendanceCloseTime,
        updatedAt: now,
      })
      .where(eq(batches.id, batchId))
      .returning({
        id: batches.id,
        readingDays: batches.readingDays,
        attendanceDay: batches.attendanceDay,
        attendanceTime: batches.attendanceTime,
        attendanceCloseTime: batches.attendanceCloseTime,
      });

    if (!updatedBatch) {
      throw new ScheduleSettingsError('BATCH_NOT_FOUND', 'Batch not found.');
    }

    const updatedGroups = await tx
      .update(paceGroups)
      .set({
        readingDays: normalizedDays,
        attendanceDay: schedule.attendanceDay,
        attendanceTime: schedule.attendanceTime,
        attendanceCloseTime: schedule.attendanceCloseTime,
        updatedAt: now,
      })
      .where(eq(paceGroups.batchId, batchId))
      .returning({
        id: paceGroups.id,
      });

    return {
      ...updatedBatch,
      updatedPaceGroupCount: updatedGroups.length,
    };
  });
}

/**
 * Updates ONLY a single pace group's active schedule ("latest change wins").
 * Verifies the pace group belongs to the specified batchId.
 * Does NOT mutate the parent batch or past tasks/attendance records.
 */
export async function updatePaceGroupSchedule(
  batchId: string,
  paceGroupId: string,
  schedule: ScheduleValues,
) {
  const [existing] = await db
    .select({ id: paceGroups.id, batchId: paceGroups.batchId })
    .from(paceGroups)
    .where(eq(paceGroups.id, paceGroupId))
    .limit(1);

  if (!existing) {
    throw new ScheduleSettingsError(
      'PACE_GROUP_NOT_FOUND',
      'Pace group not found.',
    );
  }

  if (existing.batchId !== batchId) {
    throw new ScheduleSettingsError(
      'PACE_GROUP_BATCH_MISMATCH',
      'The pace group does not belong to the specified batch.',
    );
  }

  const normalizedDays = Array.from(new Set(schedule.readingDays)).sort(
    (a, b) => a - b,
  );

  const [updated] = await db
    .update(paceGroups)
    .set({
      readingDays: normalizedDays,
      attendanceDay: schedule.attendanceDay,
      attendanceTime: schedule.attendanceTime,
      attendanceCloseTime: schedule.attendanceCloseTime,
      updatedAt: new Date(),
    })
    .where(and(eq(paceGroups.id, paceGroupId), eq(paceGroups.batchId, batchId)))
    .returning({
      id: paceGroups.id,
      batchId: paceGroups.batchId,
      readingDays: paceGroups.readingDays,
      attendanceDay: paceGroups.attendanceDay,
      attendanceTime: paceGroups.attendanceTime,
      attendanceCloseTime: paceGroups.attendanceCloseTime,
    });

  return updated;
}

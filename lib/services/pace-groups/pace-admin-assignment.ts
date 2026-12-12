import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/db';
import {
  PACE_ADMIN_PROFILE_GROUP_UNIQUE,
  paceAdminAssignments,
  paceGroups,
  profiles,
  user,
} from '@/db/schema';
import { isUniqueConstraintViolation } from '@/lib/services/database-errors';
import {
  closePaceAdminMemberAssignmentsInTransaction,
  lockPaceGroupsForMemberOwnership,
} from '@/lib/services/pace-groups/pace-member-assignment';
import type {
  AssignPaceAdminInput,
  RemovePaceAdminAssignmentInput,
  ListPaceAdminAssignmentsInput,
} from '@/lib/validations/pace-admin';

export type PaceAdminErrorCode =
  | 'PACE_GROUP_NOT_FOUND'
  | 'PROFILE_NOT_FOUND'
  | 'ASSIGNMENT_NOT_FOUND'
  | 'DUPLICATE_ASSIGNMENT';

export class PaceAdminError extends Error {
  code: PaceAdminErrorCode;
  constructor(code: PaceAdminErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'PaceAdminError';
  }
}

export type PaceAdminAssignmentRow = {
  id: string;
  profileId: string;
  paceGroupId: string;
};
export type PaceAdminAssignmentDetailRow = {
  id: string;
  notes: string | null;
  createdAt: Date;
  profile: {
    id: string;
    fullName: string | null;
    email: string;
  };
};

const ASSIGNMENT_RETURNING = {
  id: paceAdminAssignments.id,
  profileId: paceAdminAssignments.profileId,
  paceGroupId: paceAdminAssignments.paceGroupId,
};

export async function getPaceAdminAssignmentById(assignmentId: string) {
  const [existing] = await db
    .select({
      id: paceAdminAssignments.id,
      paceGroupId: paceAdminAssignments.paceGroupId,
    })
    .from(paceAdminAssignments)
    .where(eq(paceAdminAssignments.id, assignmentId))
    .limit(1);

  return existing ?? null;
}

export async function assignPaceAdmin(
  input: AssignPaceAdminInput,
  assignedByProfileId: string,
): Promise<PaceAdminAssignmentRow> {
  const { profileId, paceGroupId, notes } = input;

  const [group] = await db
    .select({ id: paceGroups.id })
    .from(paceGroups)
    .where(eq(paceGroups.id, paceGroupId))
    .limit(1);

  if (!group) {
    throw new PaceAdminError('PACE_GROUP_NOT_FOUND', 'Pace group not found.');
  }

  try {
    return await db.transaction(async (tx) => {
      await lockPaceGroupsForMemberOwnership(tx, [paceGroupId]);

      const [targetProfile] = await tx
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.id, profileId))
        .limit(1);

      if (!targetProfile) {
        throw new PaceAdminError('PROFILE_NOT_FOUND', 'Profile not found.');
      }

      const [existing] = await tx
        .select({ id: paceAdminAssignments.id })
        .from(paceAdminAssignments)
        .where(
          and(
            eq(paceAdminAssignments.profileId, profileId),
            eq(paceAdminAssignments.paceGroupId, paceGroupId),
          ),
        )
        .limit(1);

      if (existing) {
        throw new PaceAdminError(
          'DUPLICATE_ASSIGNMENT',
          'This person is already assigned to this pace group.',
        );
      }

      const [created] = await tx
        .insert(paceAdminAssignments)
        .values({
          profileId,
          paceGroupId,
          assignedBy: assignedByProfileId,
          notes,
        })
        .returning(ASSIGNMENT_RETURNING);

      return created;
    });
  } catch (error) {
    if (isUniqueConstraintViolation(error, PACE_ADMIN_PROFILE_GROUP_UNIQUE)) {
      throw new PaceAdminError(
        'DUPLICATE_ASSIGNMENT',
        'This person is already assigned to this pace group.',
      );
    }

    throw error;
  }
}

export async function removePaceAdminAssignment(
  input: RemovePaceAdminAssignmentInput,
): Promise<{ id: string }> {
  const { assignmentId } = input;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: paceAdminAssignments.id,
        paceGroupId: paceAdminAssignments.paceGroupId,
      })
      .from(paceAdminAssignments)
      .where(eq(paceAdminAssignments.id, assignmentId))
      .limit(1);

    if (!existing) {
      throw new PaceAdminError('ASSIGNMENT_NOT_FOUND', 'Assignment not found.');
    }

    await lockPaceGroupsForMemberOwnership(tx, [existing.paceGroupId]);

    const [current] = await tx
      .select({
        id: paceAdminAssignments.id,
        profileId: paceAdminAssignments.profileId,
        paceGroupId: paceAdminAssignments.paceGroupId,
      })
      .from(paceAdminAssignments)
      .where(eq(paceAdminAssignments.id, assignmentId))
      .limit(1);

    if (!current) {
      throw new PaceAdminError('ASSIGNMENT_NOT_FOUND', 'Assignment not found.');
    }

    await closePaceAdminMemberAssignmentsInTransaction(
      tx,
      current.paceGroupId,
      current.profileId,
    );
    const [deleted] = await tx
      .delete(paceAdminAssignments)
      .where(eq(paceAdminAssignments.id, assignmentId))
      .returning({ id: paceAdminAssignments.id });

    if (!deleted) {
      throw new PaceAdminError('ASSIGNMENT_NOT_FOUND', 'Assignment not found.');
    }

    return { id: deleted.id };
  });
}

export async function listPaceAdminAssignments(
  input: ListPaceAdminAssignmentsInput,
): Promise<PaceAdminAssignmentDetailRow[]> {
  const { paceGroupId } = input;

  const [group] = await db
    .select({ id: paceGroups.id })
    .from(paceGroups)
    .where(eq(paceGroups.id, paceGroupId))
    .limit(1);

  if (!group) {
    throw new PaceAdminError('PACE_GROUP_NOT_FOUND', 'Pace group not found.');
  }

  const rows = await db
    .select({
      id: paceAdminAssignments.id,
      notes: paceAdminAssignments.notes,
      createdAt: paceAdminAssignments.createdAt,
      profileId: profiles.id,
      firstName: profiles.firstName,
      fatherName: profiles.fatherName,
      email: user.email,
    })
    .from(paceAdminAssignments)
    .innerJoin(profiles, eq(paceAdminAssignments.profileId, profiles.id))
    .innerJoin(user, eq(profiles.authUserId, user.id))
    .where(eq(paceAdminAssignments.paceGroupId, paceGroupId))
    .orderBy(asc(paceAdminAssignments.createdAt));

  return rows.map((row) => ({
    id: row.id,
    notes: row.notes,
    createdAt: row.createdAt,
    profile: {
      id: row.profileId,
      fullName:
        [row.firstName, row.fatherName].filter(Boolean).join(' ') || null,
      email: row.email,
    },
  }));
}

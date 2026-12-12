import {
  and,
  asc,
  count,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
} from 'drizzle-orm';
import { db } from '@/db';
import {
  batchMemberships,
  paceAdminAssignments,
  paceGroupMemberships,
  paceGroups,
  paceMemberAssignments,
  profiles,
  user,
} from '@/db/schema';
import type { DbOrTx } from '@/lib/services/membership';
import {
  allocatePaceMembersFairly,
  type PaceMemberAdminLoad,
  type PaceMemberAllocation,
} from '@/lib/services/pace-groups/pace-member-allocation';
import {
  MAX_PACE_MEMBER_ASSIGNMENT_BATCH_SIZE,
  PACE_MEMBER_ASSIGNMENT_PAGE_SIZE,
  type AssignPaceMemberInput,
  type AutoAssignPaceMembersInput,
  type BulkAssignPaceMembersInput,
  type ConfirmPaceMemberRebalanceInput,
  type PaceMemberAssignmentWorkspaceInput,
  type PaceMemberRebalancePlanEntry,
  type PreviewPaceMemberRebalanceInput,
} from '@/lib/validations/pace-member-assignment';

export type PaceMemberAssignmentErrorCode =
  | 'PACE_GROUP_NOT_FOUND'
  | 'PACE_GROUP_ARCHIVED'
  | 'MEMBER_NOT_IN_GROUP'
  | 'PACE_ADMIN_NOT_ASSIGNED_TO_GROUP'
  | 'ASSIGNMENT_NOT_AUTOMATIC'
  | 'REBALANCE_PLAN_STALE';

export class PaceMemberAssignmentError extends Error {
  code: PaceMemberAssignmentErrorCode;

  constructor(code: PaceMemberAssignmentErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'PaceMemberAssignmentError';
  }
}

export type PaceMemberAssignmentWorkspace = {
  group: {
    id: string;
    name: string;
  };
  admins: Array<{
    profileId: string;
    fullName: string;
    email: string;
    memberCount: number;
  }>;
  members: Array<{
    profileId: string;
    fullName: string;
    email: string;
    paceAdminProfileId: string | null;
    source: 'manual' | 'automatic' | null;
  }>;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  unassignedCount: number;
};

export type PaceMemberRebalancePreview = {
  movements: PaceMemberRebalancePlanEntry[];
  currentLoads: PaceMemberAdminLoad[];
  resultingLoads: PaceMemberAdminLoad[];
};

type EligibleAdmin = {
  profileId: string;
  firstName: string | null;
  fatherName: string | null;
  grandfatherName: string | null;
  email: string;
};

const activeMemberStatuses = ['active', 'grace'] as const;

function fullName(parts: Array<string | null | undefined>): string {
  return parts
    .filter((part): part is string => Boolean(part?.trim()))
    .map((part) => part.trim())
    .join(' ');
}

export async function lockPaceGroupsForMemberOwnership(
  executor: DbOrTx,
  paceGroupIds: string[],
): Promise<void> {
  const uniqueGroupIds = [...new Set(paceGroupIds)].sort((a, b) =>
    a.localeCompare(b),
  );

  for (const paceGroupId of uniqueGroupIds) {
    await executor
      .update(paceGroups)
      .set({ updatedAt: sql`${paceGroups.updatedAt}` })
      .where(eq(paceGroups.id, paceGroupId));
  }
}

export async function closePaceMemberAssignmentInTransaction(
  executor: DbOrTx,
  profileId: string,
  paceGroupId: string,
  endedAt = new Date(),
): Promise<void> {
  await executor
    .update(paceMemberAssignments)
    .set({ endedAt })
    .where(
      and(
        eq(paceMemberAssignments.profileId, profileId),
        eq(paceMemberAssignments.paceGroupId, paceGroupId),
        isNull(paceMemberAssignments.endedAt),
      ),
    );
}

export async function closePaceAdminMemberAssignmentsInTransaction(
  executor: DbOrTx,
  paceGroupId: string,
  paceAdminProfileId: string,
  endedAt = new Date(),
): Promise<void> {
  await executor
    .update(paceMemberAssignments)
    .set({ endedAt })
    .where(
      and(
        eq(paceMemberAssignments.paceGroupId, paceGroupId),
        eq(paceMemberAssignments.paceAdminProfileId, paceAdminProfileId),
        isNull(paceMemberAssignments.endedAt),
      ),
    );
}

async function assertActivePaceGroup(
  executor: DbOrTx,
  batchId: string,
  paceGroupId: string,
): Promise<void> {
  const [group] = await executor
    .select({
      id: paceGroups.id,
      batchId: paceGroups.batchId,
      archived: paceGroups.archived,
    })
    .from(paceGroups)
    .where(eq(paceGroups.id, paceGroupId))
    .limit(1);

  if (!group || group.batchId !== batchId) {
    throw new PaceMemberAssignmentError(
      'PACE_GROUP_NOT_FOUND',
      'Pace group was not found in this batch.',
    );
  }
  if (group.archived) {
    throw new PaceMemberAssignmentError(
      'PACE_GROUP_ARCHIVED',
      'Members cannot be assigned to an archived pace group.',
    );
  }
}

async function assertActiveGroupMember(
  executor: DbOrTx,
  batchId: string,
  paceGroupId: string,
  profileId: string,
): Promise<void> {
  const [membership] = await executor
    .select({ profileId: paceGroupMemberships.profileId })
    .from(paceGroupMemberships)
    .innerJoin(
      batchMemberships,
      and(
        eq(batchMemberships.profileId, paceGroupMemberships.profileId),
        eq(batchMemberships.batchId, paceGroupMemberships.batchId),
        inArray(batchMemberships.status, [...activeMemberStatuses]),
      ),
    )
    .where(
      and(
        eq(paceGroupMemberships.batchId, batchId),
        eq(paceGroupMemberships.paceGroupId, paceGroupId),
        eq(paceGroupMemberships.profileId, profileId),
        eq(paceGroupMemberships.status, 'active'),
      ),
    )
    .limit(1);

  if (!membership) {
    throw new PaceMemberAssignmentError(
      'MEMBER_NOT_IN_GROUP',
      'Member must have an active placement in this pace group.',
    );
  }
}

async function getEligibleAdmins(
  executor: DbOrTx,
  paceGroupId: string,
): Promise<EligibleAdmin[]> {
  return executor
    .select({
      profileId: profiles.id,
      firstName: profiles.firstName,
      fatherName: profiles.fatherName,
      grandfatherName: profiles.grandfatherName,
      email: user.email,
    })
    .from(paceAdminAssignments)
    .innerJoin(profiles, eq(profiles.id, paceAdminAssignments.profileId))
    .innerJoin(user, eq(user.id, profiles.authUserId))
    .where(
      and(
        eq(paceAdminAssignments.paceGroupId, paceGroupId),
        eq(profiles.role, 'pace_admin'),
      ),
    )
    .orderBy(asc(profiles.id));
}

async function getAdminLoads(
  executor: DbOrTx,
  paceGroupId: string,
): Promise<PaceMemberAdminLoad[]> {
  const eligibleAdmins = await getEligibleAdmins(executor, paceGroupId);
  if (eligibleAdmins.length === 0) return [];

  const rows = await executor
    .select({
      profileId: paceMemberAssignments.paceAdminProfileId,
      memberCount: count(),
    })
    .from(paceMemberAssignments)
    .where(
      and(
        eq(paceMemberAssignments.paceGroupId, paceGroupId),
        isNull(paceMemberAssignments.endedAt),
      ),
    )
    .groupBy(paceMemberAssignments.paceAdminProfileId);
  const loadByAdmin = new Map(
    rows.map((row) => [row.profileId, Number(row.memberCount)]),
  );

  return eligibleAdmins.map((admin) => ({
    profileId: admin.profileId,
    memberCount: loadByAdmin.get(admin.profileId) ?? 0,
  }));
}

async function assertEligiblePaceAdmin(
  executor: DbOrTx,
  paceGroupId: string,
  paceAdminProfileId: string,
): Promise<void> {
  const [eligibleAdmin] = await executor
    .select({ profileId: profiles.id })
    .from(paceAdminAssignments)
    .innerJoin(profiles, eq(profiles.id, paceAdminAssignments.profileId))
    .where(
      and(
        eq(paceAdminAssignments.paceGroupId, paceGroupId),
        eq(paceAdminAssignments.profileId, paceAdminProfileId),
        eq(profiles.role, 'pace_admin'),
      ),
    )
    .limit(1);

  if (!eligibleAdmin) {
    throw new PaceMemberAssignmentError(
      'PACE_ADMIN_NOT_ASSIGNED_TO_GROUP',
      'Choose a Pace Admin assigned to this pace group.',
    );
  }
}

async function replaceMemberOwnership(
  executor: DbOrTx,
  input: {
    profileId: string;
    paceGroupId: string;
    paceAdminProfileId: string;
    assignedByProfileId: string | null;
    source: 'manual' | 'automatic';
    now: Date;
    currentAssignment?: typeof paceMemberAssignments.$inferSelect;
  },
): Promise<typeof paceMemberAssignments.$inferSelect> {
  const current =
    input.currentAssignment ??
    (
      await executor
        .select()
        .from(paceMemberAssignments)
        .where(
          and(
            eq(paceMemberAssignments.profileId, input.profileId),
            eq(paceMemberAssignments.paceGroupId, input.paceGroupId),
            isNull(paceMemberAssignments.endedAt),
          ),
        )
        .limit(1)
    )[0];

  if (
    current &&
    current.paceAdminProfileId === input.paceAdminProfileId &&
    current.source === input.source
  ) {
    return current;
  }

  if (current) {
    await closePaceMemberAssignmentInTransaction(
      executor,
      input.profileId,
      input.paceGroupId,
      input.now,
    );
  }

  const [created] = await executor
    .insert(paceMemberAssignments)
    .values({
      profileId: input.profileId,
      paceGroupId: input.paceGroupId,
      paceAdminProfileId: input.paceAdminProfileId,
      assignedByProfileId: input.assignedByProfileId,
      source: input.source,
      startedAt: input.now,
    })
    .returning();

  if (!created) {
    throw new Error('Pace Admin member assignment was not persisted.');
  }
  return created;
}

export async function autoAssignMembersInTransaction(
  executor: DbOrTx,
  input: {
    paceGroupId: string;
    profileIds: string[];
    assignedByProfileId: string | null;
    groupAlreadyLocked?: boolean;
  },
): Promise<(typeof paceMemberAssignments.$inferSelect)[]> {
  if (input.profileIds.length === 0) return [];

  if (!input.groupAlreadyLocked) {
    await lockPaceGroupsForMemberOwnership(executor, [input.paceGroupId]);
  }

  const eligibleAdmins = await getEligibleAdmins(executor, input.paceGroupId);
  if (eligibleAdmins.length === 0) return [];

  const uniqueProfileIds = [...new Set(input.profileIds)];
  const existingRows = await executor
    .select({ profileId: paceMemberAssignments.profileId })
    .from(paceMemberAssignments)
    .where(
      and(
        eq(paceMemberAssignments.paceGroupId, input.paceGroupId),
        inArray(paceMemberAssignments.profileId, uniqueProfileIds),
        isNull(paceMemberAssignments.endedAt),
      ),
    );
  const existingProfiles = new Set(existingRows.map((row) => row.profileId));
  const unassignedProfileIds = uniqueProfileIds.filter(
    (profileId) => !existingProfiles.has(profileId),
  );

  if (unassignedProfileIds.length === 0) return [];

  const currentLoads = await getAdminLoads(executor, input.paceGroupId);
  const allocations = allocatePaceMembersFairly(
    unassignedProfileIds,
    currentLoads,
  );
  const now = new Date();
  const assignments: (typeof paceMemberAssignments.$inferInsert)[] =
    allocations.map((allocation) => ({
      profileId: allocation.profileId,
      paceGroupId: input.paceGroupId,
      paceAdminProfileId: allocation.paceAdminProfileId,
      assignedByProfileId: input.assignedByProfileId,
      source: 'automatic',
      startedAt: now,
    }));

  return executor.insert(paceMemberAssignments).values(assignments).returning();
}

export async function movePaceMemberOwnershipInTransaction(
  executor: DbOrTx,
  input: {
    profileId: string;
    fromPaceGroupId: string | null;
    toPaceGroupId: string;
    assignedByProfileId: string | null;
    groupsAlreadyLocked?: boolean;
  },
): Promise<void> {
  if (!input.groupsAlreadyLocked) {
    await lockPaceGroupsForMemberOwnership(executor, [
      ...(input.fromPaceGroupId ? [input.fromPaceGroupId] : []),
      input.toPaceGroupId,
    ]);
  }

  if (input.fromPaceGroupId && input.fromPaceGroupId !== input.toPaceGroupId) {
    await closePaceMemberAssignmentInTransaction(
      executor,
      input.profileId,
      input.fromPaceGroupId,
    );
  }

  await autoAssignMembersInTransaction(executor, {
    paceGroupId: input.toPaceGroupId,
    profileIds: [input.profileId],
    assignedByProfileId: input.assignedByProfileId,
    groupAlreadyLocked: true,
  });
}

export async function getPaceMemberAssignmentWorkspace(
  input: PaceMemberAssignmentWorkspaceInput,
): Promise<PaceMemberAssignmentWorkspace> {
  const { batchId, paceGroupId, search } = input;
  const page = input.page ?? 1;
  await assertActivePaceGroup(db, batchId, paceGroupId);

  const [group] = await db
    .select({ id: paceGroups.id, name: paceGroups.name })
    .from(paceGroups)
    .where(eq(paceGroups.id, paceGroupId))
    .limit(1);

  if (!group) {
    throw new PaceMemberAssignmentError(
      'PACE_GROUP_NOT_FOUND',
      'Pace group was not found in this batch.',
    );
  }

  const [eligibleAdmins, loads, totalRows, unassignedRows] = await Promise.all([
    getEligibleAdmins(db, paceGroupId),
    getAdminLoads(db, paceGroupId),
    db
      .select({ total: count() })
      .from(paceGroupMemberships)
      .innerJoin(
        batchMemberships,
        and(
          eq(batchMemberships.profileId, paceGroupMemberships.profileId),
          eq(batchMemberships.batchId, paceGroupMemberships.batchId),
          inArray(batchMemberships.status, [...activeMemberStatuses]),
        ),
      )
      .where(
        and(
          eq(paceGroupMemberships.batchId, batchId),
          eq(paceGroupMemberships.paceGroupId, paceGroupId),
          eq(paceGroupMemberships.status, 'active'),
        ),
      ),
    db
      .select({ total: count() })
      .from(paceGroupMemberships)
      .innerJoin(
        batchMemberships,
        and(
          eq(batchMemberships.profileId, paceGroupMemberships.profileId),
          eq(batchMemberships.batchId, paceGroupMemberships.batchId),
          inArray(batchMemberships.status, [...activeMemberStatuses]),
        ),
      )
      .leftJoin(
        paceMemberAssignments,
        and(
          eq(paceMemberAssignments.profileId, paceGroupMemberships.profileId),
          eq(paceMemberAssignments.paceGroupId, paceGroupId),
          isNull(paceMemberAssignments.endedAt),
        ),
      )
      .where(
        and(
          eq(paceGroupMemberships.batchId, batchId),
          eq(paceGroupMemberships.paceGroupId, paceGroupId),
          eq(paceGroupMemberships.status, 'active'),
          isNull(paceMemberAssignments.id),
        ),
      ),
  ]);

  const conditions = [
    eq(paceGroupMemberships.batchId, batchId),
    eq(paceGroupMemberships.paceGroupId, paceGroupId),
    eq(paceGroupMemberships.status, 'active'),
    inArray(batchMemberships.status, [...activeMemberStatuses]),
  ];
  if (search) {
    const term = `%${search}%`;
    conditions.push(
      or(
        ilike(profiles.firstName, term),
        ilike(profiles.fatherName, term),
        ilike(profiles.grandfatherName, term),
        ilike(user.name, term),
        ilike(user.email, term),
      )!,
    );
  }

  const memberRows = await db
    .select({
      profileId: profiles.id,
      firstName: profiles.firstName,
      fatherName: profiles.fatherName,
      grandfatherName: profiles.grandfatherName,
      userName: user.name,
      email: user.email,
      paceAdminProfileId: paceMemberAssignments.paceAdminProfileId,
      source: paceMemberAssignments.source,
    })
    .from(paceGroupMemberships)
    .innerJoin(
      batchMemberships,
      and(
        eq(batchMemberships.profileId, paceGroupMemberships.profileId),
        eq(batchMemberships.batchId, paceGroupMemberships.batchId),
      ),
    )
    .innerJoin(profiles, eq(profiles.id, paceGroupMemberships.profileId))
    .innerJoin(user, eq(user.id, profiles.authUserId))
    .leftJoin(
      paceMemberAssignments,
      and(
        eq(paceMemberAssignments.profileId, paceGroupMemberships.profileId),
        eq(paceMemberAssignments.paceGroupId, paceGroupId),
        isNull(paceMemberAssignments.endedAt),
      ),
    )
    .where(and(...conditions))
    .orderBy(asc(profiles.firstName), asc(profiles.id))
    .limit(PACE_MEMBER_ASSIGNMENT_PAGE_SIZE)
    .offset((page - 1) * PACE_MEMBER_ASSIGNMENT_PAGE_SIZE);

  const total = Number(totalRows[0]?.total ?? 0);
  const loadByAdmin = new Map(
    loads.map((load) => [load.profileId, load.memberCount]),
  );

  return {
    group,
    admins: eligibleAdmins.map((admin) => ({
      profileId: admin.profileId,
      fullName:
        fullName([admin.firstName, admin.fatherName, admin.grandfatherName]) ||
        admin.email,
      email: admin.email,
      memberCount: loadByAdmin.get(admin.profileId) ?? 0,
    })),
    members: memberRows.map((member) => ({
      profileId: member.profileId,
      fullName:
        fullName([
          member.firstName,
          member.fatherName,
          member.grandfatherName,
        ]) ||
        member.userName ||
        'Unnamed member',
      email: member.email,
      paceAdminProfileId: member.paceAdminProfileId,
      source: member.source,
    })),
    page,
    pageSize: PACE_MEMBER_ASSIGNMENT_PAGE_SIZE,
    total,
    totalPages: Math.ceil(total / PACE_MEMBER_ASSIGNMENT_PAGE_SIZE),
    unassignedCount: Number(unassignedRows[0]?.total ?? 0),
  };
}

export async function assignPaceMemberToAdmin(
  input: AssignPaceMemberInput,
  assignedByProfileId: string,
  executor: DbOrTx = db,
): Promise<typeof paceMemberAssignments.$inferSelect> {
  const runTransaction = async (tx: DbOrTx) => {
    await lockPaceGroupsForMemberOwnership(tx, [input.paceGroupId]);
    await assertActivePaceGroup(tx, input.batchId, input.paceGroupId);
    await assertActiveGroupMember(
      tx,
      input.batchId,
      input.paceGroupId,
      input.profileId,
    );
    await assertEligiblePaceAdmin(
      tx,
      input.paceGroupId,
      input.paceAdminProfileId,
    );

    return replaceMemberOwnership(tx, {
      profileId: input.profileId,
      paceGroupId: input.paceGroupId,
      paceAdminProfileId: input.paceAdminProfileId,
      assignedByProfileId,
      source: 'manual',
      now: new Date(),
    });
  };

  return executor === db
    ? db.transaction(runTransaction)
    : runTransaction(executor);
}

export async function bulkAssignPaceMembersToAdmin(
  input: BulkAssignPaceMembersInput,
  assignedByProfileId: string,
  executor: DbOrTx = db,
): Promise<{ assignedCount: number }> {
  const runTransaction = async (tx: DbOrTx) => {
    await lockPaceGroupsForMemberOwnership(tx, [input.paceGroupId]);
    await assertActivePaceGroup(tx, input.batchId, input.paceGroupId);
    await assertEligiblePaceAdmin(
      tx,
      input.paceGroupId,
      input.paceAdminProfileId,
    );

    const uniqueProfileIds = [...new Set(input.profileIds)];
    for (const profileId of uniqueProfileIds) {
      await assertActiveGroupMember(
        tx,
        input.batchId,
        input.paceGroupId,
        profileId,
      );
    }

    for (const profileId of uniqueProfileIds) {
      await replaceMemberOwnership(tx, {
        profileId,
        paceGroupId: input.paceGroupId,
        paceAdminProfileId: input.paceAdminProfileId,
        assignedByProfileId,
        source: 'manual',
        now: new Date(),
      });
    }

    return { assignedCount: uniqueProfileIds.length };
  };

  return executor === db
    ? db.transaction(runTransaction)
    : runTransaction(executor);
}

export async function autoAssignUnassignedPaceMembers(
  input: AutoAssignPaceMembersInput,
  assignedByProfileId: string,
): Promise<{ assignedCount: number; assignments: PaceMemberAllocation[] }> {
  return db.transaction(async (tx) => {
    await lockPaceGroupsForMemberOwnership(tx, [input.paceGroupId]);
    await assertActivePaceGroup(tx, input.batchId, input.paceGroupId);

    const admins = await getEligibleAdmins(tx, input.paceGroupId);
    if (admins.length === 0) return { assignedCount: 0, assignments: [] };

    const unassignedRows = await tx
      .select({ profileId: paceGroupMemberships.profileId })
      .from(paceGroupMemberships)
      .innerJoin(
        batchMemberships,
        and(
          eq(batchMemberships.profileId, paceGroupMemberships.profileId),
          eq(batchMemberships.batchId, paceGroupMemberships.batchId),
          inArray(batchMemberships.status, [...activeMemberStatuses]),
        ),
      )
      .leftJoin(
        paceMemberAssignments,
        and(
          eq(paceMemberAssignments.profileId, paceGroupMemberships.profileId),
          eq(paceMemberAssignments.paceGroupId, input.paceGroupId),
          isNull(paceMemberAssignments.endedAt),
        ),
      )
      .where(
        and(
          eq(paceGroupMemberships.batchId, input.batchId),
          eq(paceGroupMemberships.paceGroupId, input.paceGroupId),
          eq(paceGroupMemberships.status, 'active'),
          isNull(paceMemberAssignments.id),
        ),
      )
      .orderBy(
        asc(paceGroupMemberships.startDate),
        asc(paceGroupMemberships.profileId),
      )
      .limit(MAX_PACE_MEMBER_ASSIGNMENT_BATCH_SIZE);
    const profileIds = unassignedRows.map((row) => row.profileId);
    const allocations = allocatePaceMembersFairly(
      profileIds,
      await getAdminLoads(tx, input.paceGroupId),
    );
    if (allocations.length === 0) {
      return { assignedCount: 0, assignments: [] };
    }

    const now = new Date();
    await tx
      .insert(paceMemberAssignments)
      .values(
        allocations.map((allocation) => ({
          profileId: allocation.profileId,
          paceGroupId: input.paceGroupId,
          paceAdminProfileId: allocation.paceAdminProfileId,
          assignedByProfileId,
          source: 'automatic' as const,
          startedAt: now,
        })),
      )
      .returning();

    return {
      assignedCount: allocations.length,
      assignments: allocations,
    };
  });
}

async function computeRebalancePreview(
  executor: DbOrTx,
  input: PreviewPaceMemberRebalanceInput,
): Promise<PaceMemberRebalancePreview> {
  await assertActivePaceGroup(executor, input.batchId, input.paceGroupId);
  const profileIds = [...new Set(input.profileIds)].sort((a, b) =>
    a.localeCompare(b),
  );
  if (profileIds.length !== input.profileIds.length) {
    throw new PaceMemberAssignmentError(
      'REBALANCE_PLAN_STALE',
      'A member appears more than once in the rebalance selection.',
    );
  }

  for (const profileId of profileIds) {
    await assertActiveGroupMember(
      executor,
      input.batchId,
      input.paceGroupId,
      profileId,
    );
  }

  const currentAssignments = await executor
    .select()
    .from(paceMemberAssignments)
    .where(
      and(
        eq(paceMemberAssignments.paceGroupId, input.paceGroupId),
        inArray(paceMemberAssignments.profileId, profileIds),
        isNull(paceMemberAssignments.endedAt),
      ),
    );
  const assignmentByMember = new Map(
    currentAssignments.map((assignment) => [assignment.profileId, assignment]),
  );

  for (const profileId of profileIds) {
    const assignment = assignmentByMember.get(profileId);
    if (!assignment || assignment.source !== 'automatic') {
      throw new PaceMemberAssignmentError(
        'ASSIGNMENT_NOT_AUTOMATIC',
        'Only automatically assigned members can be rebalanced.',
      );
    }
  }

  const currentLoads = await getAdminLoads(executor, input.paceGroupId);
  const loadByAdmin = new Map(
    currentLoads.map((load) => [load.profileId, load.memberCount]),
  );
  for (const profileId of profileIds) {
    const assignment = assignmentByMember.get(profileId);
    if (assignment) {
      loadByAdmin.set(
        assignment.paceAdminProfileId,
        (loadByAdmin.get(assignment.paceAdminProfileId) ?? 0) - 1,
      );
    }
  }

  const allocations = allocatePaceMembersFairly(
    profileIds,
    [...loadByAdmin.entries()].map(([adminProfileId, memberCount]) => ({
      profileId: adminProfileId,
      memberCount,
    })),
  );
  const movements = allocations.map((allocation) => ({
    profileId: allocation.profileId,
    fromPaceAdminProfileId: assignmentByMember.get(allocation.profileId)!
      .paceAdminProfileId,
    toPaceAdminProfileId: allocation.paceAdminProfileId,
  }));
  const resultingLoads = new Map(
    [...loadByAdmin.entries()].map(([profileId, memberCount]) => [
      profileId,
      memberCount,
    ]),
  );
  for (const allocation of allocations) {
    resultingLoads.set(
      allocation.paceAdminProfileId,
      (resultingLoads.get(allocation.paceAdminProfileId) ?? 0) + 1,
    );
  }

  return {
    movements,
    currentLoads,
    resultingLoads: [...resultingLoads.entries()]
      .map(([profileId, memberCount]) => ({ profileId, memberCount }))
      .sort((a, b) => a.profileId.localeCompare(b.profileId)),
  };
}

export async function previewPaceMemberRebalance(
  input: PreviewPaceMemberRebalanceInput,
): Promise<PaceMemberRebalancePreview> {
  return computeRebalancePreview(db, input);
}

export async function confirmPaceMemberRebalance(
  input: ConfirmPaceMemberRebalanceInput,
  assignedByProfileId: string,
): Promise<{ movedCount: number }> {
  return db.transaction(async (tx) => {
    await lockPaceGroupsForMemberOwnership(tx, [input.paceGroupId]);
    const currentPreview = await computeRebalancePreview(tx, {
      batchId: input.batchId,
      paceGroupId: input.paceGroupId,
      profileIds: input.plan.map((entry) => entry.profileId),
    });
    const suppliedPlan = [...input.plan].sort((a, b) =>
      a.profileId.localeCompare(b.profileId),
    );
    const currentPlan = [...currentPreview.movements].sort((a, b) =>
      a.profileId.localeCompare(b.profileId),
    );
    const isCurrent =
      suppliedPlan.length === currentPlan.length &&
      suppliedPlan.every(
        (entry, index) =>
          entry.profileId === currentPlan[index]?.profileId &&
          entry.fromPaceAdminProfileId ===
            currentPlan[index]?.fromPaceAdminProfileId &&
          entry.toPaceAdminProfileId ===
            currentPlan[index]?.toPaceAdminProfileId,
      );

    if (!isCurrent) {
      throw new PaceMemberAssignmentError(
        'REBALANCE_PLAN_STALE',
        'The group workload changed after this preview. Refresh and preview the rebalance again.',
      );
    }

    const now = new Date();
    let movedCount = 0;
    for (const movement of currentPlan) {
      if (movement.fromPaceAdminProfileId === movement.toPaceAdminProfileId) {
        continue;
      }

      await replaceMemberOwnership(tx, {
        profileId: movement.profileId,
        paceGroupId: input.paceGroupId,
        paceAdminProfileId: movement.toPaceAdminProfileId,
        assignedByProfileId,
        source: 'automatic',
        now,
      });
      movedCount += 1;
    }

    return { movedCount };
  });
}

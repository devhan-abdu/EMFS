import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/db';
import {
  resolvePaceGroupGrant,
  type PaceGroupGrant,
} from '@/lib/auth/authorize';
import type { CurrentUser } from '@/lib/auth/session';
import {
  batchDailyTasks,
  dailyProgress,
  paceGroupMemberships,
  paceMemberAssignments,
  profiles,
} from '@/db/schema';

export type GroupMember = { id: string; name: string };

export type MemberScope =
  { kind: 'all' } | { kind: 'assigned'; adminProfileId: string };

export function memberScopeFromGrant(
  grant: PaceGroupGrant,
  profileId: string,
): MemberScope {
  if (grant === 'pace_admin') {
    return { kind: 'assigned', adminProfileId: profileId };
  }
  return { kind: 'all' };
}

export async function resolveMemberScope(
  user: CurrentUser,
  paceGroupId: string,
): Promise<MemberScope> {
  const grant = await resolvePaceGroupGrant(user, paceGroupId);
  return memberScopeFromGrant(grant, user.profile.id);
}

function toMember(m: {
  id: string;
  firstName: string | null;
  fatherName: string | null;
  grandfatherName: string | null;
}): GroupMember {
  return {
    id: m.id,
    name:
      [m.firstName, m.fatherName, m.grandfatherName]
        .filter(Boolean)
        .join(' ') || 'Member',
  };
}

const memberColumns = {
  id: profiles.id,
  firstName: profiles.firstName,
  fatherName: profiles.fatherName,
  grandfatherName: profiles.grandfatherName,
};

/** Every active member of the group, with names. Only for a viewer whose scope is `all`. */
export async function getActiveGroupMembers(
  paceGroupId: string,
): Promise<GroupMember[]> {
  const rows = await db
    .select(memberColumns)
    .from(paceGroupMemberships)
    .innerJoin(profiles, eq(profiles.id, paceGroupMemberships.profileId))
    .where(
      and(
        eq(paceGroupMemberships.paceGroupId, paceGroupId),
        eq(paceGroupMemberships.status, 'active'),
      ),
    );
  return rows.map(toMember).sort((a, b) => a.name.localeCompare(b.name));
}

/** How many active members the group has. Names are not loaded. */
export async function countActiveGroupMembers(
  paceGroupId: string,
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(paceGroupMemberships)
    .where(
      and(
        eq(paceGroupMemberships.paceGroupId, paceGroupId),
        eq(paceGroupMemberships.status, 'active'),
      ),
    );
  return Number(row?.value ?? 0);
}

/**
 * Active members assigned to one pace admin (assignment not ended AND membership active).
 * Uses pace_member_assignments_group_admin_active_idx.
 */
export async function getAssignedMembers(
  paceGroupId: string,
  adminProfileId: string,
): Promise<GroupMember[]> {
  const rows = await db
    .select(memberColumns)
    .from(paceMemberAssignments)
    .innerJoin(profiles, eq(profiles.id, paceMemberAssignments.profileId))
    .innerJoin(
      paceGroupMemberships,
      and(
        eq(paceGroupMemberships.profileId, paceMemberAssignments.profileId),
        eq(paceGroupMemberships.paceGroupId, paceMemberAssignments.paceGroupId),
        eq(paceGroupMemberships.status, 'active'),
      ),
    )
    .where(
      and(
        eq(paceMemberAssignments.paceGroupId, paceGroupId),
        eq(paceMemberAssignments.paceAdminProfileId, adminProfileId),
        isNull(paceMemberAssignments.endedAt),
      ),
    );
  return rows.map(toMember).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getMembersForViewer(
  paceGroupId: string,
  scope: MemberScope,
) {
  if (scope.kind === 'all') {
    const mine = await getActiveGroupMembers(paceGroupId);
    return { scope, mine, groupSize: mine.length };
  }
  const [mine, groupSize] = await Promise.all([
    getAssignedMembers(paceGroupId, scope.adminProfileId),
    countActiveGroupMembers(paceGroupId),
  ]);
  return { scope, mine, groupSize };
}

export type ViewerMembers = Awaited<ReturnType<typeof getMembersForViewer>>;

/** How many of the given members marked one task done. */
export async function countTaskDone(taskId: string, members: GroupMember[]) {
  if (members.length === 0) return 0;
  const rows = await db
    .selectDistinct({ profileId: dailyProgress.profileId })
    .from(dailyProgress)
    .where(
      and(
        eq(dailyProgress.taskId, taskId),
        eq(dailyProgress.status, 'done'),
        inArray(
          dailyProgress.profileId,
          members.map((m) => m.id),
        ),
      ),
    );
  return rows.length;
}

export type MemberReadingStats = GroupMember & {
  /** Consecutive published tasks marked done, newest first. */
  streak: number;
};

/**
 * Reading streaks: extra context only (task page). Attendance is what evaluates members.
 * Today's task does not break a streak, since members may still be reading it.
 */
export async function getMemberReadingStats(
  paceGroupId: string,
  members: GroupMember[],
  today: string,
  lookback = 30,
): Promise<MemberReadingStats[]> {
  if (members.length === 0) return [];

  const tasks = await db
    .select({
      id: batchDailyTasks.id,
      scheduledDate: batchDailyTasks.scheduledDate,
    })
    .from(batchDailyTasks)
    .where(
      and(
        eq(batchDailyTasks.paceGroupId, paceGroupId),
        eq(batchDailyTasks.publicationStatus, 'published'),
      ),
    )
    .orderBy(desc(batchDailyTasks.batchDayNumber))
    .limit(lookback);

  if (tasks.length === 0) return members.map((m) => ({ ...m, streak: 0 }));

  const done = await db
    .select({
      profileId: dailyProgress.profileId,
      taskId: dailyProgress.taskId,
    })
    .from(dailyProgress)
    .where(
      and(
        inArray(
          dailyProgress.taskId,
          tasks.map((t) => t.id),
        ),
        inArray(
          dailyProgress.profileId,
          members.map((m) => m.id),
        ),
        eq(dailyProgress.status, 'done'),
      ),
    );
  const doneSet = new Set(done.map((d) => `${d.profileId}:${d.taskId}`));

  return members.map((member) => {
    let streak = 0;
    for (const task of tasks) {
      const isDone = doneSet.has(`${member.id}:${task.id}`);
      if (task.scheduledDate === today && !isDone) continue;
      if (!isDone) break;
      streak += 1;
    }
    return { ...member, streak };
  });
}

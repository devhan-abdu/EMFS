import 'server-only';

import { and, desc, eq, inArray } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchMemberships,
  batches,
  paceGroupMemberships,
  paceGroups,
} from '@/db/schema';

export type MemberActiveContext = {
  batch: typeof batches.$inferSelect;
  paceGroup: typeof paceGroups.$inferSelect;
  paceGroupMembership: typeof paceGroupMemberships.$inferSelect;
};

/**
 * Resolves the authenticated member's active batch and non-archived pace group.
 * Always derives scope from database membership records — never from client input.
 * Accepts both 'active' and 'grace' batch memberships, matching lib/auth/authorize.ts.
 */
export async function resolveMemberActiveContext(
  profileId: string,
): Promise<MemberActiveContext | null> {
  const membership = await db.query.batchMemberships.findFirst({
    where: and(
      eq(batchMemberships.profileId, profileId),
      inArray(batchMemberships.status, ['active', 'grace']),
    ),
    orderBy: [desc(batchMemberships.createdAt)],
  });

  if (!membership) {
    return null;
  }

  const batch = await db.query.batches.findFirst({
    where: eq(batches.id, membership.batchId),
  });

  if (!batch) {
    return null;
  }

  const activeGroupMemberships = await db.query.paceGroupMemberships.findMany({
    where: and(
      eq(paceGroupMemberships.profileId, profileId),
      eq(paceGroupMemberships.status, 'active'),
    ),
  });

  for (const groupMembership of activeGroupMemberships) {
    const paceGroup = await db.query.paceGroups.findFirst({
      where: and(
        eq(paceGroups.id, groupMembership.paceGroupId),
        eq(paceGroups.batchId, membership.batchId),
        eq(paceGroups.archived, false),
      ),
    });

    if (paceGroup) {
      return {
        batch,
        paceGroup,
        paceGroupMembership: groupMembership,
      };
    }
  }

  return null;
}

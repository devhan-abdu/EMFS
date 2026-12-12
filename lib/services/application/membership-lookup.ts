import { eq } from 'drizzle-orm';

import { db } from '@/db';
import { batchMemberships } from '@/db/schema';

/**
 * Looks up a batch membership record by its ID for authorization scoping.
 */
export async function getBatchMembershipById(membershipId: string) {
  return db.query.batchMemberships.findFirst({
    where: eq(batchMemberships.id, membershipId),
  });
}

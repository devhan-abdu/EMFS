import { eq } from 'drizzle-orm';

import { db } from '@/db';
import { profiles } from '@/db/schema';
import { hasAdminAssignment } from '@/lib/auth/authorize';

/**
 * Returns whether the signed-in user should land in the admin workspace by default.
 */
export async function hasAdminRedirectAccess(authUserId: string) {
  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.authUserId, authUserId),
  });

  return profile
    ? profile.isSuperAdmin || (await hasAdminAssignment(profile.id))
    : false;
}

import { count, eq } from 'drizzle-orm';

import { db } from '@/db';
import { profiles } from '@/db/schema';

export type UpdateSuperAdminAccessResult =
  { ok: true } | { ok: false; error: string };

/**
 * Toggles global super-admin access while preventing self-lockout or removing the last super admin.
 */
export async function updateSuperAdminAccess(params: {
  actorProfileId: string;
  targetProfileId: string;
  enabled: boolean;
}): Promise<UpdateSuperAdminAccessResult> {
  const { actorProfileId, targetProfileId, enabled } = params;

  if (targetProfileId === actorProfileId && !enabled) {
    return { ok: false, error: 'You cannot remove your own global access.' };
  }

  const target = await db.query.profiles.findFirst({
    where: eq(profiles.id, targetProfileId),
  });
  if (!target) {
    return { ok: false, error: 'Profile not found.' };
  }

  if (target.isSuperAdmin && !enabled) {
    const [superAdminCount] = await db
      .select({ value: count() })
      .from(profiles)
      .where(eq(profiles.isSuperAdmin, true));
    if (Number(superAdminCount?.value ?? 0) <= 1) {
      return {
        ok: false,
        error: 'At least one global super admin must remain.',
      };
    }
  }

  await db
    .update(profiles)
    .set({ isSuperAdmin: enabled, updatedAt: new Date() })
    .where(eq(profiles.id, targetProfileId));

  return { ok: true };
}

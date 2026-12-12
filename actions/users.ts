'use server';

import { revalidatePath } from 'next/cache';

import { requireSuperAdmin } from '@/lib/auth/authorize';
import { updateSuperAdminAccess } from '@/lib/services/users/super-admin';
import { updateSuperAdminAccessSchema } from '@/lib/validations/users';

export type SuperAdminAccessActionState =
  { ok: true } | { ok: false; error: string } | null;

export async function updateSuperAdminAccessAction(
  _previousState: SuperAdminAccessActionState,
  formData: FormData,
): Promise<SuperAdminAccessActionState> {
  const actor = await requireSuperAdmin();
  const parsed = updateSuperAdminAccessSchema.safeParse({
    profileId: formData.get('profileId'),
    isSuperAdmin: formData.get('isSuperAdmin'),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? 'Invalid super-admin access update.',
    };
  }

  const result = await updateSuperAdminAccess({
    actorProfileId: actor.profile.id,
    targetProfileId: parsed.data.profileId,
    enabled: parsed.data.isSuperAdmin === 'true',
  });

  if (!result.ok) {
    return result;
  }

  revalidatePath('/admin/platform/roles');
  revalidatePath('/admin');
  return { ok: true };
}

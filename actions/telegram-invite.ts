'use server';

import { getCurrentUser } from '@/lib/auth/session';
import { createMemberGroupInvite } from '@/lib/services/telegram/group-invite';

export async function getGroupInviteAction(batchId: string) {
  const user = await getCurrentUser();

  if (!user || user.via !== 'telegram') {
    return {
      ok: false as const,
      error: 'Please open EMFSC through Telegram.',
    };
  }

  return createMemberGroupInvite(user.profile.id, batchId);
}

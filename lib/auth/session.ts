import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { eq } from 'drizzle-orm';
import { auth } from '@/lib/auth/auth';
import { db } from '@/db';
import { profiles, type Profile } from '@/db/schema';
import { TG_COOKIE, verifyTgSession } from '@/lib/telegram/session';

export type CurrentUser = {
  authUserId: string | null;
  email: string | null;
  via: 'telegram' | 'web';
  profile: Profile;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // 1. Mini app session
  const token = (await cookies()).get(TG_COOKIE)?.value;
  if (token) {
    const profileId = await verifyTgSession(token);
    if (profileId) {
      const profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, profileId),
      });
      if (profile) {
        return {
          authUserId: null,
          email: null,
          via: 'telegram',
          profile: profile,
        };
      }
    }
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.authUserId, session.user.id),
  });
  if (!profile) throw new Error(`No profile for auth user ${session.user.id}`);
  return {
    authUserId: session.user.id,
    email: session.user.email,
    via: 'web',
    profile,
  };
});

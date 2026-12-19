import { eq } from 'drizzle-orm';

import { db } from '@/db';
import { profiles } from '@/db/schema';

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type TelegramIdentity = {
  telegramUserId: bigint;
  username: string | null;
  dmAllowed: boolean;
};

export type TelegramLinkStatus = {
  connected: boolean;
  telegramUserId: bigint | null;
  username: string | null;
  dmAllowed: boolean;
  linkedAt: Date | null;
};

export type TelegramLinkErrorCode =
  'PROFILE_NOT_FOUND' | 'TELEGRAM_ALREADY_LINKED' | 'PROFILE_ALREADY_LINKED';

export class TelegramProfileError extends Error {
  constructor(
    public code: TelegramLinkErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'TelegramProfileError';
  }
}

/**
 * Find an EMFS profile using the authenticated Better Auth user ID.
 */
export async function getProfileByAuthUserId(authUserId: string) {
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.authUserId, authUserId))
    .limit(1);

  return profile ?? null;
}

/**
 * Get the Telegram connection status of an EMFS profile.
 */
export async function getTelegramLinkStatus(
  profileId: string,
): Promise<TelegramLinkStatus> {
  const [profile] = await db
    .select({
      telegramUserId: profiles.telegramUserId,
      username: profiles.telegramUsername,
      dmAllowed: profiles.telegramDmAllowed,
      linkedAt: profiles.telegramLinkedAt,
    })
    .from(profiles)
    .where(eq(profiles.id, profileId))
    .limit(1);

  if (!profile) {
    throw new TelegramProfileError('PROFILE_NOT_FOUND', 'Profile not found.');
  }

  return {
    connected: profile.telegramUserId !== null,
    telegramUserId: profile.telegramUserId,
    username: profile.username,
    dmAllowed: profile.dmAllowed,
    linkedAt: profile.linkedAt,
  };
}

/**
 * Link a Telegram identity to an EMFS profile.
 *
 * Must be called inside an existing database transaction.
 */
export async function linkTelegram(
  profileId: string,
  identity: TelegramIdentity,
  tx: DbTransaction,
) {
  const { telegramUserId, username, dmAllowed } = identity;

  // 1. Ensure the profile exists.
  const [profile] = await tx
    .select()
    .from(profiles)
    .where(eq(profiles.id, profileId))
    .limit(1);

  if (!profile) {
    throw new TelegramProfileError('PROFILE_NOT_FOUND', 'Profile not found.');
  }

  // 2. Check whether this Telegram identity belongs to another profile.
  const [existingOwner] = await tx
    .select({
      id: profiles.id,
    })
    .from(profiles)
    .where(eq(profiles.telegramUserId, telegramUserId))
    .limit(1);

  if (existingOwner && existingOwner.id !== profileId) {
    throw new TelegramProfileError(
      'TELEGRAM_ALREADY_LINKED',
      'This Telegram account is already linked to another EMFS account.',
    );
  }

  // 3. Prevent replacing an existing Telegram identity.
  if (
    profile.telegramUserId !== null &&
    profile.telegramUserId !== telegramUserId
  ) {
    throw new TelegramProfileError(
      'PROFILE_ALREADY_LINKED',
      'This EMFS account is already linked to another Telegram account.',
    );
  }

  // 4. Update the profile.
  const [updatedProfile] = await tx
    .update(profiles)
    .set({
      telegramUserId,
      telegramUsername: username,
      telegramDmAllowed: dmAllowed,

      // Preserve the original linking date when refreshing identity data.
      telegramLinkedAt: profile.telegramLinkedAt ?? new Date(),

      updatedAt: new Date(),
    })
    .where(eq(profiles.id, profileId))
    .returning();

  return updatedProfile;
}

import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { profiles } from '@/db/schema';
import { TelegramUser } from '@/lib/telegram/verify-init-data';

export async function upsertProfileFromTelegram(tg: TelegramUser) {
  const [profile] = await db
    .insert(profiles)
    .values({
      telegramUserId: BigInt(tg.id),
      telegramUsername: tg.username ?? null,
      telegramLinkedAt: new Date(),
      telegramDmAllowed: tg.allows_write_to_pm === true,
      firstName: tg.first_name,
      fatherName: tg.last_name ?? null,
    })
    .onConflictDoUpdate({
      target: profiles.telegramUserId,
      set: {
        telegramUsername: tg.username ?? null,
        telegramDmAllowed: sql`${profiles.telegramDmAllowed} OR ${tg.allows_write_to_pm === true}`,
        updatedAt: new Date(),
      },
    })
    .returning();
  return profile;
}

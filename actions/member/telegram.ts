'use server';

import { and, eq, inArray } from 'drizzle-orm';

import { db } from '@/db';
import { batchMemberships, telegramChats } from '@/db/schema';

import { getCurrentUser } from '@/lib/auth/session';
import { getBot } from '@/lib/telegram/bot-instance';

export async function getGroupInviteAction(batchId: string) {
  const user = await getCurrentUser();

  if (!user || user.via !== 'telegram') {
    return {
      ok: false as const,
      error: 'Please open EMFSC through Telegram.',
    };
  }

  const [membership] = await db
    .select({
      chatId: telegramChats.chatId,
    })
    .from(batchMemberships)
    .innerJoin(
      telegramChats,
      eq(telegramChats.batchId, batchMemberships.batchId),
    )
    .where(
      and(
        eq(batchMemberships.profileId, user.profile.id),
        eq(batchMemberships.batchId, batchId),
        inArray(batchMemberships.status, ['approved', 'active']),
        eq(telegramChats.status, 'active'),
      ),
    )
    .limit(1);

  if (!membership) {
    return {
      ok: false as const,
      error: 'Your batch Telegram group is not ready yet.',
    };
  }

  const bot = getBot();

  if (!bot) {
    return {
      ok: false as const,
      error: 'Telegram bot is unavailable.',
    };
  }

  try {
    const invite = await bot.api.createChatInviteLink(
      membership.chatId.toString(),
      {
        creates_join_request: true,
        name: 'EMFSC group access',
        expire_date: Math.floor(Date.now() / 1000) + 3600,
      },
    );

    return {
      ok: true as const,
      url: invite.invite_link,
    };
  } catch (error) {
    console.error('Telegram invite creation failed:', error);

    return {
      ok: false as const,
      error:
        "Unable to create a group join request. Ask your batch admin to check the bot's Invite Users permission.",
    };
  }
}

import { and, eq, inArray } from 'drizzle-orm';
import type { Bot } from 'grammy';

import { db } from '@/db';
import { batchMemberships, profiles, telegramChats } from '@/db/schema';

export function registerChatJoinRequestHandler(bot: Bot) {
  bot.on('chat_join_request', async (ctx) => {
    const request = ctx.chatJoinRequest;
    const chat = request.chat;

    if (chat.type !== 'supergroup') return;

    const [membership] = await db
      .select({ profileId: profiles.id })
      .from(telegramChats)
      .innerJoin(
        batchMemberships,
        and(
          eq(batchMemberships.batchId, telegramChats.batchId),
          inArray(batchMemberships.status, ['approved', 'active']),
        ),
      )
      .innerJoin(
        profiles,
        and(
          eq(profiles.id, batchMemberships.profileId),
          eq(profiles.telegramUserId, BigInt(request.from.id)),
        ),
      )
      .where(
        and(
          eq(telegramChats.chatId, BigInt(chat.id)),
          eq(telegramChats.status, 'active'),
        ),
      )
      .limit(1);

    if (!membership) {
      await ctx.api.declineChatJoinRequest(chat.id, request.from.id);
      return;
    }

    await ctx.api.approveChatJoinRequest(chat.id, request.from.id);
  });
}

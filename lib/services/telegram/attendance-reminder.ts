import { and, eq } from 'drizzle-orm';
import { GrammyError, HttpError, InlineKeyboard } from 'grammy';

import { db } from '@/db';
import { telegramChatTopics, telegramChats } from '@/db/schema';
import { sanitizeTelegramHtml } from '@/lib/curriculum/sanitize-telegram-html';
import { createTelegramApi } from '@/lib/telegram/client';
import { buildTelegramMiniAppUrl } from '@/lib/telegram/mini-app-links';

class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

function describeSendError(error: unknown): string {
  if (error instanceof UserFacingError) return error.message;

  if (error instanceof GrammyError) {
    switch (error.error_code) {
      case 400:
        return 'Telegram rejected the reminder. Check the message text and the group topic.';
      case 401:
        return 'The Telegram bot is not authorized. Contact an administrator.';
      case 403:
        return 'The bot was removed from the Telegram group or cannot post there.';
      case 429:
        return 'Telegram is limiting how fast the bot can post. Please retry shortly.';
      default:
        return 'Telegram could not deliver the reminder. Please retry.';
    }
  }

  if (error instanceof HttpError) {
    return 'Could not reach Telegram. Please retry.';
  }

  return 'Could not send attendance reminder because of an internal error.';
}

export async function sendAttendanceReminder(params: {
  paceGroupId: string;
  weekId: string;
  content: string;
}): Promise<{ chatId: string; messageId: number }> {
  const sanitizedContent = sanitizeTelegramHtml(params.content).trim();

  if (!sanitizedContent) {
    throw new UserFacingError('Enter reminder message text.');
  }

  try {
    const [topic] = await db
      .select({
        messageThreadId: telegramChatTopics.messageThreadId,
        telegramChatId: telegramChats.chatId,
      })
      .from(telegramChatTopics)
      .innerJoin(
        telegramChats,
        and(
          eq(telegramChats.id, telegramChatTopics.telegramChatId),
          eq(telegramChats.status, 'active'),
        ),
      )
      .where(
        and(
          eq(telegramChatTopics.paceGroupId, params.paceGroupId),
          eq(telegramChatTopics.kind, 'pace_group'),
        ),
      )
      .limit(1);

    if (!topic) {
      throw new UserFacingError(
        'This pace group has no active Telegram topic configured.',
      );
    }

    const reflectionsUrl = buildTelegramMiniAppUrl(
      process.env.TELEGRAM_MINI_APP_URL,
      `reflections_${params.weekId}`,
    );

    if (!reflectionsUrl) {
      throw new UserFacingError(
        'Telegram Mini App URL (TELEGRAM_MINI_APP_URL) is not configured.',
      );
    }

    const api = createTelegramApi();

    const replyMarkup = new InlineKeyboard().url(
      'Open Reflections',
      reflectionsUrl,
    );

    const message = await api.sendMessage(
      Number(topic.telegramChatId),
      sanitizedContent,
      {
        message_thread_id: topic.messageThreadId,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      },
    );

    return {
      chatId: String(message.chat.id),
      messageId: message.message_id,
    };
  } catch (error) {
    const safeMessage = describeSendError(error);
    console.error('Attendance reminder Telegram delivery failed:', error);
    throw new UserFacingError(safeMessage);
  }
}

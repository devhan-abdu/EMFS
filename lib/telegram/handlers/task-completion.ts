import type { Bot } from 'grammy';

import {
  completeTelegramTask,
  TelegramTaskCompletionError,
} from '@/lib/services/telegram/task-completion';

const TASK_DONE_CALLBACK = /^task_done:([0-9a-f-]{36})$/i;

export function registerTaskCompletionHandler(bot: Bot) {
  bot.callbackQuery(TASK_DONE_CALLBACK, async (ctx) => {
    const callback = ctx.callbackQuery;
    const taskId = callback.data.match(TASK_DONE_CALLBACK)?.[1];
    const message = callback.message;

    if (
      !taskId ||
      !message ||
      !('message_thread_id' in message) ||
      message.message_thread_id === undefined ||
      message.chat.type !== 'supergroup' ||
      callback.from.is_bot
    ) {
      await ctx.answerCallbackQuery({
        text: 'This task button is not available here.',
        show_alert: true,
      });
      return;
    }

    try {
      const result = await completeTelegramTask({
        taskId,
        telegramUserId: callback.from.id,
        telegramChatId: message.chat.id,
        messageThreadId: message.message_thread_id,
        telegramMessageId: message.message_id,
      });
      await ctx.answerCallbackQuery({
        text: result.statusChanged
          ? 'Task marked done.'
          : 'Already marked done.',
      });
    } catch (error) {
      if (error instanceof TelegramTaskCompletionError) {
        await ctx.answerCallbackQuery({
          text: error.message,
          show_alert: true,
        });
        return;
      }

      console.error('Telegram task completion failed:', error);
      await ctx.answerCallbackQuery({
        text: 'Could not record this task. Please try again.',
        show_alert: true,
      });
    }
  });
}

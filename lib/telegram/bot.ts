import { Bot } from 'grammy';
import { autoRetry } from '@grammyjs/auto-retry';
import { registerChatEventHandlers } from './handlers/chat-events';
import { registerChatJoinRequestHandler } from './handlers/chat-join-request';
import { registerStartHandler } from './handlers/start';
import { registerTopicHandler } from './handlers/register-topic';
import { registerTaskCompletionHandler } from './handlers/task-completion';

/**
 * Builds the bot. Pure construction, no side effects at import time, so it is
 * safe to import from Next.js route files and from the polling script alike.
 */
export function createBot(token: string): Bot {
  const bot = new Bot(token);
  bot.api.config.use(autoRetry({ maxRetryAttempts: 3, maxDelaySeconds: 10 }));

  bot.use(async (ctx, next) => {
    console.log('[tg]', ctx.update.update_id, Object.keys(ctx.update), {
      newMembers: ctx.message?.new_chat_members?.map((m) => m.username),
    });
    await next();
  });
  registerStartHandler(bot);
  registerChatEventHandlers(bot);
  registerChatJoinRequestHandler(bot);
  registerTopicHandler(bot);
  registerTaskCompletionHandler(bot);

  bot.catch((err) => {
    console.error(
      `Telegram update ${err.ctx.update.update_id} failed:`,
      err.error,
    );
  });

  return bot;
}

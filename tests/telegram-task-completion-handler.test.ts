import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Bot } from 'grammy';

const mocks = vi.hoisted(() => ({
  completeTelegramTask: vi.fn(),
}));

vi.mock('@/lib/services/telegram/task-completion', () => ({
  completeTelegramTask: mocks.completeTelegramTask,
  TelegramTaskCompletionError: class TelegramTaskCompletionError extends Error {},
}));

import { registerTaskCompletionHandler } from '@/lib/telegram/handlers/task-completion';
import { TelegramTaskCompletionError } from '@/lib/services/telegram/task-completion';

const TASK_ID = 'e4e6d453-1480-4bdf-94e0-049e93b70f4b';
const CHAT_ID = -1001234567890;
const THREAD_ID = 24;
const MESSAGE_ID = 100;
let updateId = 0;

function makeHandlerBot() {
  const bot = new Bot('123456:TEST', {
    botInfo: {
      id: 123456,
      is_bot: true,
      first_name: 'EMFS',
      username: 'emfs_test_bot',
      can_join_groups: true,
      can_read_all_group_messages: false,
      supports_inline_queries: false,
      can_connect_to_business: false,
      has_topics_enabled: true,
      allows_users_to_create_topics: false,
    },
  });
  const answers: Record<string, unknown>[] = [];
  bot.api.config.use(async (_previous, method, payload) => {
    if (method === 'answerCallbackQuery') {
      answers.push(payload as Record<string, unknown>);
    }
    return { ok: true, result: true } as never;
  });
  registerTaskCompletionHandler(bot);
  return { bot, answers };
}

function completionUpdate(
  options: {
    chatType?: 'supergroup' | 'group';
    includeThread?: boolean;
    threadId?: number;
    fromIsBot?: boolean;
  } = {},
) {
  return {
    update_id: ++updateId,
    callback_query: {
      id: `callback-${updateId}`,
      from: {
        id: 55,
        is_bot: options.fromIsBot ?? false,
        first_name: 'Member',
      },
      message: {
        message_id: MESSAGE_ID,
        date: 0,
        chat: {
          id: CHAT_ID,
          type: options.chatType ?? 'supergroup',
          title: 'Reading group',
        },
        text: 'Task message',
        ...(options.includeThread === false
          ? {}
          : { message_thread_id: options.threadId ?? THREAD_ID }),
      },
      chat_instance: 'chat-instance',
      data: `task_done:${TASK_ID}`,
    },
  };
}

describe('Telegram task completion handler', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.completeTelegramTask.mockResolvedValue({ statusChanged: true });
  });

  it('records completion using the original group topic and message identity', async () => {
    const { bot, answers } = makeHandlerBot();

    await bot.handleUpdate(completionUpdate() as never);

    expect(mocks.completeTelegramTask).toHaveBeenCalledWith({
      taskId: TASK_ID,
      telegramUserId: 55,
      telegramChatId: CHAT_ID,
      messageThreadId: THREAD_ID,
      telegramMessageId: MESSAGE_ID,
    });
    expect(answers[0]).toMatchObject({ text: 'Task marked done.' });
  });

  it('confirms when the member has already marked the task done', async () => {
    mocks.completeTelegramTask.mockResolvedValue({ statusChanged: false });
    const { bot, answers } = makeHandlerBot();

    await bot.handleUpdate(completionUpdate() as never);

    expect(answers[0]).toMatchObject({ text: 'Already marked done.' });
  });

  it.each([
    { chatType: 'group' as const },
    { includeThread: false },
    { fromIsBot: true },
  ])(
    'rejects callbacks that are not from an eligible topic member',
    async (options) => {
      const { bot, answers } = makeHandlerBot();

      await bot.handleUpdate(completionUpdate(options) as never);

      expect(mocks.completeTelegramTask).not.toHaveBeenCalled();
      expect(answers[0]).toMatchObject({
        text: 'This task button is not available here.',
        show_alert: true,
      });
    },
  );

  it('shows the progress-service validation message to the member', async () => {
    mocks.completeTelegramTask.mockRejectedValue(
      new TelegramTaskCompletionError(
        'Only active members can mark this done.',
      ),
    );
    const { bot, answers } = makeHandlerBot();

    await bot.handleUpdate(completionUpdate() as never);

    expect(answers[0]).toMatchObject({
      text: 'Only active members can mark this done.',
      show_alert: true,
    });
  });
});

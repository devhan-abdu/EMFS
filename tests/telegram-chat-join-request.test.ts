import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Bot } from 'grammy';

const mocks = vi.hoisted(() => ({ select: vi.fn() }));

vi.mock('@/db', () => ({ db: { select: mocks.select } }));

import { registerChatJoinRequestHandler } from '@/lib/telegram/handlers/chat-join-request';
import { registerStartHandler } from '@/lib/telegram/handlers/start';

const CHAT_ID = -1001234567890;
const USER_ID = 6341805523;

function mockMembershipLookup(found: boolean) {
  const rows = found ? [{ profileId: 'profile-1' }] : [];
  const query = {
    from() {
      return query;
    },
    innerJoin() {
      return query;
    },
    where() {
      return query;
    },
    limit() {
      return query;
    },
    then(resolve: (result: typeof rows) => unknown) {
      return Promise.resolve(rows).then(resolve);
    },
  };
  mocks.select.mockReturnValue(query);
}

function makeBot() {
  const bot = new Bot('123456:TEST', {
    botInfo: {
      id: 123456,
      is_bot: true,
      first_name: 'Test',
      username: 'testbot',
      can_join_groups: true,
      can_read_all_group_messages: false,
      supports_inline_queries: false,
      can_connect_to_business: false,
      has_main_web_app: false,
      has_topics_enabled: false,
      allows_users_to_create_topics: false,
    },
  });
  const approved: number[] = [];
  const declined: number[] = [];
  const replies: string[] = [];

  bot.api.config.use(async (_previous, method, payload) => {
    const request = payload as Record<string, unknown>;
    if (method === 'sendMessage') {
      replies.push(String(request.text));
    }
    if (method === 'approveChatJoinRequest') {
      approved.push(Number(request.user_id));
    }
    if (method === 'declineChatJoinRequest') {
      declined.push(Number(request.user_id));
    }
    return { ok: true, result: true } as never;
  });

  registerChatJoinRequestHandler(bot);
  return { bot, approved, declined, replies };
}

function makeUpdate(chat: { id: number; type: string }) {
  return {
    update_id: 1,
    chat_join_request: {
      chat,
      from: { id: USER_ID, is_bot: false, first_name: 'Member' },
      user_chat_id: USER_ID,
      date: 0,
    },
  };
}

describe('Telegram chat join request handler', () => {
  beforeEach(() => vi.resetAllMocks());

  it('approves registered batch members', async () => {
    mockMembershipLookup(true);
    const { bot, approved, declined } = makeBot();

    await bot.handleUpdate(
      makeUpdate({ id: CHAT_ID, type: 'supergroup' }) as never,
    );

    expect(approved).toEqual([USER_ID]);
    expect(declined).toEqual([]);
  });

  it('declines users without an approved or active membership', async () => {
    mockMembershipLookup(false);
    const { bot, approved, declined } = makeBot();

    await bot.handleUpdate(
      makeUpdate({ id: CHAT_ID, type: 'supergroup' }) as never,
    );

    expect(approved).toEqual([]);
    expect(declined).toEqual([USER_ID]);
  });

  it('ignores channel join requests', async () => {
    const { bot, approved, declined } = makeBot();

    await bot.handleUpdate(
      makeUpdate({ id: CHAT_ID, type: 'channel' }) as never,
    );

    expect(mocks.select).not.toHaveBeenCalled();
    expect(approved).toEqual([]);
    expect(declined).toEqual([]);
  });

  it('ignores private /start codes', async () => {
    const { bot, replies } = makeBot();
    registerStartHandler(bot);

    await bot.handleUpdate({
      update_id: 2,
      message: {
        message_id: 1,
        date: 0,
        chat: { id: USER_ID, type: 'private', first_name: 'Member' },
        from: { id: USER_ID, is_bot: false, first_name: 'Member' },
        text: '/start PRIVATE_CODE',
        entities: [{ type: 'bot_command', offset: 0, length: 6 }],
      },
    } as never);

    expect(replies).toEqual([]);
  });
});

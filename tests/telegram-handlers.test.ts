import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Bot } from 'grammy';

const mocks = vi.hoisted(() => ({
  applyBotMembershipChange: vi.fn(),
  findPendingLinkCode: vi.fn(),
  migrateChatId: vi.fn(),
  retryPendingLinkCode: vi.fn(),
  restoreLinkedChat: vi.fn(),
  syncNewBatchTopics: vi.fn(),
  attemptLink: vi.fn(),
}));

vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/services/telegram/connection', () => ({
  applyBotMembershipChange: mocks.applyBotMembershipChange,
  findPendingLinkCode: mocks.findPendingLinkCode,
  migrateChatId: mocks.migrateChatId,
  retryPendingLinkCode: mocks.retryPendingLinkCode,
}));
vi.mock('@/lib/services/telegram/topic-sync', () => ({
  restoreLinkedChat: mocks.restoreLinkedChat,
  syncNewBatchTopics: mocks.syncNewBatchTopics,
}));
vi.mock('../lib/telegram/handlers/start', () => ({
  attemptLink: mocks.attemptLink,
}));

import { registerChatEventHandlers } from '../lib/telegram/handlers/chat-events';

const CHAT = -1001234567890;
const BOT_ID = 123456;

function makeBot() {
  const bot = new Bot('123456:TEST', {
    botInfo: {
      id: BOT_ID,
      is_bot: true,
      first_name: 'T',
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
  registerChatEventHandlers(bot);
  return { bot };
}

let updateId = 0;

describe('chat events', () => {
  beforeEach(() => vi.resetAllMocks());

  it('records the bot being removed from a supergroup', async () => {
    const { bot } = makeBot();
    await bot.handleUpdate({
      update_id: ++updateId,
      my_chat_member: {
        chat: { id: CHAT, type: 'supergroup', title: 'G' },
        from: { id: 5, is_bot: false, first_name: 'A' },
        date: 0,
        old_chat_member: {
          status: 'administrator',
          user: { id: BOT_ID, is_bot: true, first_name: 'T' },
        },
        new_chat_member: {
          status: 'kicked',
          user: { id: BOT_ID, is_bot: true, first_name: 'T' },
          until_date: 0,
        },
      },
    } as never);
    expect(mocks.applyBotMembershipChange).toHaveBeenCalledWith(
      {},
      BigInt(CHAT),
      { status: 'kicked', canManageTopics: false },
    );
  });

  it('ignores membership changes in private chats', async () => {
    const { bot } = makeBot();
    await bot.handleUpdate({
      update_id: ++updateId,
      my_chat_member: {
        chat: { id: 77, type: 'private', first_name: 'A' },
        from: { id: 77, is_bot: false, first_name: 'A' },
        date: 0,
        old_chat_member: {
          status: 'member',
          user: { id: BOT_ID, is_bot: true, first_name: 'T' },
        },
        new_chat_member: {
          status: 'kicked',
          user: { id: BOT_ID, is_bot: true, first_name: 'T' },
          until_date: 0,
        },
      },
    } as never);
    expect(mocks.applyBotMembershipChange).not.toHaveBeenCalled();
  });

  it('follows a group to its new supergroup id', async () => {
    const { bot } = makeBot();
    await bot.handleUpdate({
      update_id: ++updateId,
      message: {
        message_id: 1,
        date: 0,
        chat: { id: -4000, type: 'group', title: 'G' },
        migrate_to_chat_id: CHAT,
      },
    } as never);
    expect(mocks.migrateChatId).toHaveBeenCalledWith(
      {},
      BigInt(-4000),
      BigInt(CHAT),
    );
  });
});

import { describe, expect, it, vi } from 'vitest';
import {
  ANNOUNCEMENT_TOPIC_NAME,
  restoreLinkedChat,
  syncNewBatchTopics,
} from '../lib/services/telegram/topic-sync';
import type { TelegramApiPort } from '../lib/services/telegram/api-port';
import { makeFakeExecutor } from './helpers/fake-executor';

vi.mock('@/db', () => ({ db: {} }));

const BATCH_ID = '3f2b8f0e-6a52-4a7e-9c55-0d1d9f6a1111';
const CHAT_ROW_ID = '7c1d2e3f-0000-4000-8000-000000000001';
const CHAT_ID = BigInt('-1001234567890');

const readyChat = {
  id: CHAT_ROW_ID,
  chatId: CHAT_ID,
  batchId: BATCH_ID,
  title: 'Batch 5',
  status: 'active',
  isForum: true,
  canManageTopics: true,
};

const makePort = (
  overrides: Partial<TelegramApiPort> = {},
): TelegramApiPort => ({
  getMe: async () => ({ id: 99 }),
  getChat: async () => ({ title: 'Batch 5', isForum: true }),
  getChatMember: async () => ({
    status: 'administrator',
    canManageTopics: true,
  }),
  createForumTopic: vi.fn(async () => ({ messageThreadId: 1 })),
  editForumTopic: vi.fn(async () => {}),
  sendMessage: vi.fn(async () => {}),
  leaveChat: vi.fn(async () => {}),
  ...overrides,
});

describe('syncNewBatchTopics', () => {
  it('fails with NOT_CONNECTED when the batch has no chat', async () => {
    const executor = makeFakeExecutor({ selects: [[]] });
    await expect(
      syncNewBatchTopics(executor, makePort(), BATCH_ID),
    ).rejects.toMatchObject({ code: 'NOT_CONNECTED' });
  });

  it('refuses when Topics are off', async () => {
    const executor = makeFakeExecutor({
      selects: [[{ ...readyChat, isForum: false }]],
    });
    await expect(
      syncNewBatchTopics(executor, makePort(), BATCH_ID),
    ).rejects.toMatchObject({ code: 'NOT_A_FORUM' });
  });

  it('refuses when the bot lacks the Manage topics right', async () => {
    const executor = makeFakeExecutor({
      selects: [[{ ...readyChat, canManageTopics: false }]],
    });
    await expect(
      syncNewBatchTopics(executor, makePort(), BATCH_ID),
    ).rejects.toMatchObject({ code: 'TELEGRAM_API_ERROR' });
  });

  it('creates missing pace-group topics and announcement topic', async () => {
    const port = makePort({
      createForumTopic: vi
        .fn()
        .mockResolvedValueOnce({ messageThreadId: 101 })
        .mockResolvedValueOnce({ messageThreadId: 102 }),
    });
    const executor = makeFakeExecutor({
      selects: [
        [readyChat],
        [
          {
            id: 'g1',
            name: 'Alpha',
            minPages: 10,
            maxPages: 10,
            archived: false,
          },
        ],
        [],
        [],
      ],
      inserts: [[{ id: 't1' }], [{ id: 't2' }]],
    });

    const report = await syncNewBatchTopics(executor, port, BATCH_ID);

    expect(port.createForumTopic).toHaveBeenCalledTimes(2);
    expect(report).toEqual([
      'Alpha · 10 pages (created)',
      'Announcements (created)',
    ]);
  });

  it('synchronizes existing mapped pace-group and announcement topics', async () => {
    const port = makePort();
    const executor = makeFakeExecutor({
      selects: [
        [readyChat],
        [
          {
            id: 'g1',
            name: 'Alpha',
            minPages: 10,
            maxPages: 10,
            archived: false,
          },
        ],
        [{ id: 'topic-1', messageThreadId: 55 }],
        [{ id: 'topic-ann', messageThreadId: 77 }],
      ],
    });

    const report = await syncNewBatchTopics(executor, port, BATCH_ID);

    expect(port.createForumTopic).not.toHaveBeenCalled();
    expect(port.editForumTopic).toHaveBeenCalledWith(
      Number(CHAT_ID),
      77,
      ANNOUNCEMENT_TOPIC_NAME,
    );
    expect(report).toEqual([
      'Alpha · 10 pages (synchronized)',
      'Announcements (synchronized)',
    ]);
  });
});

describe('restoreLinkedChat', () => {
  it('skips topic creation when batch uses existing_topics mode', async () => {
    const port = makePort();
    const executor = makeFakeExecutor({
      first: { telegramChats: [readyChat] },
      selects: [[{ mode: 'existing_topics' }]],
    });

    const report = await restoreLinkedChat(executor, port, BATCH_ID);

    expect(report).toEqual([]);
    expect(port.createForumTopic).not.toHaveBeenCalled();
  });
});

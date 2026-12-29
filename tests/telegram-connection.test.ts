import { describe, expect, it, vi } from 'vitest';
import {
  applyBotMembershipChange,
  consumeLinkCode,
  disconnect,
  getConnection,
  retryPendingLinkCode,
  syncChatInfo,
} from '../lib/services/telegram/connection';
import type { TelegramApiPort } from '../lib/services/telegram/api-port';
import { makeFakeExecutor } from './helpers/fake-executor';

vi.mock('@/db', () => ({ db: {} }));

const BATCH_ID = '3f2b8f0e-6a52-4a7e-9c55-0d1d9f6a1111';
const CHAT_ROW_ID = '7c1d2e3f-0000-4000-8000-000000000001';
const CHAT_ID = BigInt('-1001234567890');

const baseInput = {
  code: 'ABCD2345',
  chatId: CHAT_ID,
  title: 'Batch 5',
  isForum: true,
  canManageTopics: true,
};

const usedCode = { batchId: BATCH_ID, createdBy: 'actor-1' };
const linkCode = {
  id: 'link-1',
  ...usedCode,
  expiresAt: new Date('2099-01-15T00:00:00Z'),
  usedAt: null,
};
const batchRecord = {
  id: BATCH_ID,
  name: 'Batch 5',
  telegramTopicSyncMode: 'managed',
};

describe('consumeLinkCode', () => {
  it('fails when the code is unknown, expired or already used', async () => {
    const executor = makeFakeExecutor({ updates: [[]] });
    await expect(consumeLinkCode(executor, baseInput)).rejects.toMatchObject({
      code: 'INVALID_OR_EXPIRED_CODE',
    });
  });

  it('rejects a chat that is already linked', async () => {
    const executor = makeFakeExecutor({
      updates: [[usedCode]],
      selects: [[batchRecord]],
      first: {
        telegramLinkCodes: [linkCode],
        telegramChats: [{ id: CHAT_ROW_ID }],
      },
    });
    await expect(consumeLinkCode(executor, baseInput)).rejects.toMatchObject({
      code: 'CHAT_ALREADY_LINKED',
    });
  });

  it('rejects a batch that already has a group', async () => {
    const executor = makeFakeExecutor({
      updates: [[usedCode]],
      selects: [[batchRecord]],
      first: {
        telegramLinkCodes: [linkCode],
        telegramChats: [undefined, { id: CHAT_ROW_ID, status: 'active' }],
      },
    });
    await expect(consumeLinkCode(executor, baseInput)).rejects.toMatchObject({
      code: 'BATCH_ALREADY_LINKED',
    });
  });

  it('rejects a group without Topics enabled', async () => {
    const executor = makeFakeExecutor({
      updates: [[usedCode]],
      selects: [[batchRecord]],
      first: {
        telegramLinkCodes: [linkCode],
        telegramChats: [undefined, undefined],
      },
    });
    await expect(
      consumeLinkCode(executor, { ...baseInput, isForum: false }),
    ).rejects.toMatchObject({ code: 'NOT_A_FORUM' });
  });

  it('rejects a positive (non-group) chat id before touching the db', async () => {
    const executor = makeFakeExecutor();
    await expect(
      consumeLinkCode(executor, { ...baseInput, chatId: BigInt(42) }),
    ).rejects.toThrow();
  });

  it('links the chat to the code batch and returns the batch name', async () => {
    const executor = makeFakeExecutor({
      updates: [[usedCode]],
      selects: [[batchRecord]],
      first: {
        telegramLinkCodes: [linkCode],
        telegramChats: [undefined, undefined],
      },
      inserts: [[{ id: CHAT_ROW_ID, batchId: BATCH_ID, chatId: CHAT_ID }]],
    });

    const result = await consumeLinkCode(executor, baseInput);

    expect(result.batchName).toBe('Batch 5');
    expect(executor.inserted[0]).toMatchObject({
      chatId: CHAT_ID,
      batchId: BATCH_ID,
      isForum: true,
      linkedBy: 'actor-1',
    });
  });
});

describe('getConnection', () => {
  it('returns not connected with the active code when there is no chat', async () => {
    const expiresAt = new Date('2026-10-18T10:15:00Z');
    const executor = makeFakeExecutor({
      first: {
        telegramChats: [undefined],
        telegramLinkCodes: [
          { code: 'ABCD2345', expiresAt, pendingChatId: null },
        ],
      },
    });

    const view = await getConnection(
      executor,
      BATCH_ID,
      new Date('2026-10-18T10:00:00Z'),
    );

    expect(view).toEqual({
      connected: false,
      botRemoved: false,
      previousTitle: null,
      activeCode: {
        code: 'ABCD2345',
        expiresAt,
        minutesLeft: 15,
        pending: false,
      },
    });
  });

  it('re-checks a pending group and completes its connection when ready', async () => {
    const pendingCode = {
      ...linkCode,
      code: 'ABCD2345',
      pendingChatId: CHAT_ID,
    };
    const executor = makeFakeExecutor({
      updates: [[usedCode]],
      selects: [[batchRecord]],
      first: {
        telegramLinkCodes: [pendingCode, pendingCode],
        telegramChats: [undefined, undefined],
      },
      inserts: [[{ id: CHAT_ROW_ID, batchId: BATCH_ID, chatId: CHAT_ID }]],
    });
    const api: Pick<TelegramApiPort, 'getMe' | 'getChat' | 'getChatMember'> = {
      getMe: async () => ({ id: 99 }),
      getChat: async () => ({ title: 'Batch 5', isForum: true }),
      getChatMember: async () => ({
        status: 'administrator',
        canManageTopics: true,
      }),
    };

    const result = await retryPendingLinkCode(executor, api, BATCH_ID);

    expect(result.batchName).toBe('Batch 5');
    expect(executor.inserted[0]).toMatchObject({
      chatId: CHAT_ID,
      batchId: BATCH_ID,
      isForum: true,
      canManageTopics: true,
    });
  });

  it('uses the latest Telegram Topics state when retrying a pending group', async () => {
    const pendingCode = {
      ...linkCode,
      code: 'ABCD2345',
      pendingChatId: CHAT_ID,
    };
    const executor = makeFakeExecutor({
      selects: [[batchRecord]],
      first: {
        telegramLinkCodes: [pendingCode, pendingCode],
      },
    });
    const api: Pick<TelegramApiPort, 'getMe' | 'getChat' | 'getChatMember'> = {
      getMe: async () => ({ id: 99 }),
      getChat: async () => ({ title: 'Batch 5', isForum: false }),
      getChatMember: async () => ({
        status: 'administrator',
        canManageTopics: true,
      }),
    };

    await expect(
      retryPendingLinkCode(executor, api, BATCH_ID),
    ).rejects.toMatchObject({ code: 'NOT_A_FORUM' });
  });

  it('maps pace groups to their topic threads and never exposes the chat id', async () => {
    const executor = makeFakeExecutor({
      first: {
        telegramChats: [
          {
            id: CHAT_ROW_ID,
            chatId: CHAT_ID,
            title: 'Batch 5',
            isForum: true,
            status: 'active',
            canManageTopics: true,
            linkedAt: new Date('2026-10-18T09:00:00Z'),
          },
        ],
      },
      many: {
        paceGroups: [
          [
            { id: 'g1', name: 'Alpha' },
            { id: 'g2', name: 'Beta' },
          ],
        ],
        telegramChatTopics: [
          [
            { kind: 'pace_group', paceGroupId: 'g1', messageThreadId: 11 },
            { kind: 'announcement', paceGroupId: null, messageThreadId: 5 },
          ],
        ],
        telegramTopicDiscoveries: [
          [
            {
              id: 'discovery-1',
              messageThreadId: 12,
              topicName: 'Reading 10',
            },
          ],
        ],
      },
    });

    const view = await getConnection(executor, BATCH_ID);

    expect(view.connected).toBe(true);
    if (!view.connected) return;
    expect(view.paceGroups).toEqual([
      { id: 'g1', name: 'Alpha', messageThreadId: 11 },
      { id: 'g2', name: 'Beta', messageThreadId: null },
    ]);
    expect(view.announcementThreadId).toBe(5);
    expect(view.discoveredTopics).toEqual([
      { id: 'discovery-1', messageThreadId: 12, topicName: 'Reading 10' },
    ]);
    expect(
      JSON.stringify(view, (_, v) => (typeof v === 'bigint' ? 'big' : v)),
    ).not.toContain('1001234567890');
    expect('chatId' in view.chat).toBe(false);
  });
});

describe('disconnect', () => {
  it('reports whether a link was removed', async () => {
    const api = { leaveChat: vi.fn().mockResolvedValue(undefined) };
    expect(
      await disconnect(
        makeFakeExecutor({
          first: {
            telegramChats: [
              { id: CHAT_ROW_ID, chatId: CHAT_ID, status: 'active' },
            ],
          },
        }),
        api,
        BATCH_ID,
      ),
    ).toBe(true);
    expect(
      await disconnect(
        makeFakeExecutor({ first: { telegramChats: [undefined] } }),
        api,
        BATCH_ID,
      ),
    ).toBe(false);
  });
});

describe('applyBotMembershipChange', () => {
  it('marks the chat bot_removed when the bot left', async () => {
    const executor = makeFakeExecutor({
      first: {
        telegramChats: [
          { id: CHAT_ROW_ID, batchId: BATCH_ID, canManageTopics: true },
        ],
      },
    });
    await applyBotMembershipChange(executor, CHAT_ID, {
      status: 'kicked',
      canManageTopics: false,
    });
    expect(executor.update).toHaveBeenCalledTimes(1);
  });
});

describe('syncChatInfo', () => {
  const port = (overrides: Partial<TelegramApiPort> = {}): TelegramApiPort => ({
    getMe: async () => ({ id: 99 }),
    getChat: async () => ({ title: 'Renamed', isForum: true }),
    getChatMember: async () => ({
      status: 'administrator',
      canManageTopics: true,
    }),
    createForumTopic: async () => ({ messageThreadId: 1 }),
    sendMessage: async () => {},
    ...overrides,
  });

  it('fails with NOT_CONNECTED when the batch has no chat', async () => {
    const executor = makeFakeExecutor({
      first: { telegramChats: [undefined] },
    });
    await expect(
      syncChatInfo(executor, port(), BATCH_ID),
    ).rejects.toMatchObject({ code: 'NOT_CONNECTED' });
  });

  it('marks the chat bot_removed and reports a Telegram error when unreachable', async () => {
    const executor = makeFakeExecutor({
      first: {
        telegramChats: [{ id: CHAT_ROW_ID, chatId: CHAT_ID, title: 'x' }],
      },
    });
    await expect(
      syncChatInfo(
        executor,
        port({
          getChat: async () => {
            throw { description: 'Bad Request: chat not found' };
          },
        }),
        BATCH_ID,
      ),
    ).rejects.toMatchObject({ code: 'TELEGRAM_API_ERROR' });
    expect(executor.update).toHaveBeenCalledTimes(1);
  });

  it('refreshes title, topics flag and rights from Telegram', async () => {
    const executor = makeFakeExecutor({
      first: {
        telegramChats: [{ id: CHAT_ROW_ID, chatId: CHAT_ID, title: 'old' }],
      },
    });
    await syncChatInfo(executor, port(), BATCH_ID);
    expect(executor.update).toHaveBeenCalledTimes(1);
  });
});

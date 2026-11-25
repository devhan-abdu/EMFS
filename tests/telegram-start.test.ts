import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  consumeLinkCode: vi.fn(),
  isChatLinked: vi.fn(),
  markLinkCodePending: vi.fn(),
  syncNewBatchTopics: vi.fn(),
}));

vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/services/telegram/connection', () => ({
  consumeLinkCode: mocks.consumeLinkCode,
  isChatLinked: mocks.isChatLinked,
  markLinkCodePending: mocks.markLinkCodePending,
}));
vi.mock('@/lib/services/telegram/topic-sync', () => ({
  syncNewBatchTopics: mocks.syncNewBatchTopics,
}));

import { TelegramConnectionError } from '../lib/services/telegram/errors';
import { attemptLink } from '../lib/telegram/handlers/start';

const context = {
  chat: { id: -1001234567890, type: 'supergroup' },
  me: { id: 123 },
  getChat: vi.fn(async () => ({
    title: 'Batch 5',
    is_forum: true,
  })),
  api: {
    getChatMember: vi.fn(async () => ({
      status: 'administrator',
      can_manage_topics: true,
    })),
  },
};

describe('attemptLink', () => {
  beforeEach(() => vi.resetAllMocks());

  it('distinguishes Topics being disabled from missing Manage Topics rights', async () => {
    mocks.consumeLinkCode.mockRejectedValue(
      new TelegramConnectionError('NOT_A_FORUM', 'Enable Topics.'),
    );
    const topicsDisabled = await attemptLink(context as never, 'ABCD2345');
    expect(topicsDisabled.text).toContain(
      'Telegram reports Topics are disabled',
    );

    mocks.consumeLinkCode.mockRejectedValue(
      new TelegramConnectionError('LINK_BLOCKED', 'Manage Topics required.'),
    );
    const rightsMissing = await attemptLink(context as never, 'ABCD2346');
    expect(rightsMissing.text).toContain(
      'group administrator with Manage Topics',
    );
    expect(rightsMissing.text).not.toContain('Topics are disabled');
    expect(mocks.markLinkCodePending).toHaveBeenCalledTimes(2);
  });
});

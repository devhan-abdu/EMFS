import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getBot: vi.fn(),
  select: vi.fn(),
  createChatInviteLink: vi.fn(),
}));

vi.mock('@/db', () => ({ db: { select: mocks.select } }));
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock('@/lib/telegram/bot-instance', () => ({
  getBot: mocks.getBot,
}));

import { getGroupInviteAction } from '@/actions/member/telegram';

function mockMembershipLookup(rows: { chatId: bigint }[]) {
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

describe('getGroupInviteAction', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('creates a join-request invite for the current Telegram member', async () => {
    mockMembershipLookup([{ chatId: BigInt('-1001234567890') }]);
    mocks.getCurrentUser.mockResolvedValue({
      via: 'telegram',
      profile: { id: 'profile-1' },
    });
    mocks.createChatInviteLink.mockResolvedValue({
      invite_link: 'https://t.me/+invite',
    });
    mocks.getBot.mockReturnValue({
      api: { createChatInviteLink: mocks.createChatInviteLink },
    });

    const result = await getGroupInviteAction('batch-1');

    expect(result).toEqual({ ok: true, url: 'https://t.me/+invite' });
    expect(mocks.createChatInviteLink).toHaveBeenCalledWith(
      '-1001234567890',
      expect.objectContaining({ creates_join_request: true }),
    );
  });

  it('does not create invites for non-Telegram sessions', async () => {
    mocks.getCurrentUser.mockResolvedValue({
      via: 'web',
      profile: { id: 'profile-1' },
    });

    const result = await getGroupInviteAction('batch-1');

    expect(result.ok).toBe(false);
    expect(mocks.select).not.toHaveBeenCalled();
    expect(mocks.getBot).not.toHaveBeenCalled();
  });

  it('does not create invites without an approved batch membership', async () => {
    mockMembershipLookup([]);
    mocks.getCurrentUser.mockResolvedValue({
      via: 'telegram',
      profile: { id: 'profile-1' },
    });

    const result = await getGroupInviteAction('batch-1');

    expect(result).toEqual({
      ok: false,
      error: 'Your batch Telegram group is not ready yet.',
    });
    expect(mocks.getBot).not.toHaveBeenCalled();
  });
});

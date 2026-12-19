import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  recordDailyProgressForProfile: vi.fn(),
}));

vi.mock('@/db', () => ({
  db: { select: mocks.select },
}));

vi.mock('@/lib/services/daily-progress', () => ({
  DailyProgressError: class DailyProgressError extends Error {},
  recordDailyProgressForProfile: mocks.recordDailyProgressForProfile,
}));

import { completeTelegramTask } from '@/lib/services/telegram/task-completion';

function queryBuilder<T>(rows: T[]) {
  const builder = {
    from: vi.fn(() => builder),
    innerJoin: vi.fn(() => builder),
    where: vi.fn(() => builder),
    then<TResult1 = T[], TResult2 = never>(
      onfulfilled?: ((value: T[]) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?:
        ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return Promise.resolve(rows).then(onfulfilled, onrejected);
    },
  };
  return builder;
}

describe('completeTelegramTask', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.select.mockImplementation(() => queryBuilder([]));
  });

  it('records completion for the linked profile using the product-local date', async () => {
    const recordResult = { statusChanged: false };
    mocks.select.mockImplementation(() =>
      queryBuilder([{ profileId: 'profile-1', taskId: 'task-1' }]),
    );
    mocks.recordDailyProgressForProfile.mockResolvedValue(recordResult);

    const result = await completeTelegramTask({
      taskId: 'task-1',
      telegramUserId: 55,
      telegramChatId: -1001234567890,
      messageThreadId: 24,
      telegramMessageId: 100,
      now: new Date('2026-09-20T21:00:00.000Z'),
    });

    expect(result).toBe(recordResult);
    expect(mocks.recordDailyProgressForProfile).toHaveBeenCalledWith(
      'profile-1',
      {
        taskId: 'task-1',
        status: 'done',
        localDate: '2026-09-21',
      },
    );
  });

  it('rejects callbacks without a matching delivered task before recording progress', async () => {
    await expect(
      completeTelegramTask({
        taskId: 'task-1',
        telegramUserId: 55,
        telegramChatId: -1001234567890,
        messageThreadId: 24,
        telegramMessageId: 100,
      }),
    ).rejects.toThrow('This task is not available in this Telegram topic.');

    expect(mocks.recordDailyProgressForProfile).not.toHaveBeenCalled();
  });
});

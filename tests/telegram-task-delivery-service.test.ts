import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  select: vi.fn(),
  update: vi.fn(),
  sendMessage: vi.fn(),
  sendPhoto: vi.fn(),
  selectResults: [] as unknown[][],
  returningResults: [] as unknown[][],
  updatedValues: [] as Record<string, unknown>[],
  lockOrder: [] as string[],
}));

vi.mock('@/db', () => ({
  db: {
    transaction: mocks.transaction,
    select: mocks.select,
    update: mocks.update,
  },
}));

vi.mock('@/lib/telegram/client', () => ({
  createTelegramApi: () => ({
    sendMessage: mocks.sendMessage,
    sendPhoto: mocks.sendPhoto,
  }),
}));

import { dispatchDueTelegramTaskDeliveries } from '@/lib/services/telegram/task-delivery';
import { batchDailyTasks, telegramTaskDeliveries } from '@/db/schema';

function queryBuilder<T>(rows: T[]) {
  let table: unknown;
  const builder = {
    from: vi.fn((source: unknown) => {
      table = source;
      return builder;
    }),
    innerJoin: vi.fn(() => builder),
    where: vi.fn(() => builder),
    orderBy: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    for: vi.fn(() => {
      if (table === batchDailyTasks) mocks.lockOrder.push('task');
      if (table === telegramTaskDeliveries) mocks.lockOrder.push('delivery');
      return builder;
    }),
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

function updateBuilder() {
  const builder = {
    set: vi.fn((value: Record<string, unknown>) => {
      mocks.updatedValues.push(value);
      return builder;
    }),
    where: vi.fn(() => builder),
    returning: vi.fn(() => queryBuilder(mocks.returningResults.shift() ?? [])),
    then<TResult1 = undefined, TResult2 = never>(
      onfulfilled?:
        ((value: undefined) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?:
        ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return Promise.resolve(undefined).then(onfulfilled, onrejected);
    },
  };
  return builder;
}

const tx = {
  select: vi.fn(() => queryBuilder(mocks.selectResults.shift() ?? [])),
  update: vi.fn(() => updateBuilder()),
};

const taskMessage = {
  taskId: 'task-1',
  publicationStatus: 'draft',
  contentOverride: null,
  imageUrl: null,
  stepContent: 'Read <b>pages 1–5</b>',
  startPage: 1,
  endPage: 5,
  bookTitle: 'A & Book',
  paceGroupId: 'group-1',
  messageThreadId: 24,
  telegramChatId: BigInt(-1001234567890),
};

describe('dispatchDueTelegramTaskDeliveries', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.selectResults.length = 0;
    mocks.returningResults.length = 0;
    mocks.updatedValues.length = 0;
    mocks.lockOrder.length = 0;
    tx.select.mockImplementation(() =>
      queryBuilder(mocks.selectResults.shift() ?? []),
    );
    tx.update.mockImplementation(() => updateBuilder());
    mocks.select.mockImplementation(() =>
      queryBuilder(mocks.selectResults.shift() ?? []),
    );
    mocks.update.mockImplementation(() => updateBuilder());
    mocks.transaction.mockImplementation(
      async (operation: (transaction: typeof tx) => Promise<unknown>) =>
        operation(tx),
    );
  });

  it('claims, sends, and publishes a due task with a Done callback', async () => {
    const now = new Date('2026-09-21T00:00:00.000Z');
    mocks.selectResults.push(
      [{ id: 'delivery-1', taskId: 'task-1', attemptCount: 0 }],
      [taskMessage],
      [{ id: 'task-1' }],
      [{ id: 'delivery-1' }],
    );
    mocks.returningResults.push([{ id: 'task-1' }]);
    mocks.sendMessage.mockResolvedValue({
      chat: { id: Number(taskMessage.telegramChatId) },
      message_id: 100,
    });

    const result = await dispatchDueTelegramTaskDeliveries(now);

    expect(result).toMatchObject({ claimed: 1, sent: 1, failed: 0 });
    expect(mocks.lockOrder).toEqual(['delivery', 'task', 'delivery']);
    expect(mocks.sendMessage).toHaveBeenCalledOnce();
    const [chatId, text, options] = mocks.sendMessage.mock.calls[0];
    expect(chatId).toBe(Number(taskMessage.telegramChatId));
    expect(text).toContain('<b>A &amp; Book</b>');
    expect(text).toContain('Read <b>pages 1–5</b>');
    expect(options.message_thread_id).toBe(24);
    expect(options.reply_markup.inline_keyboard[0][0]).toMatchObject({
      text: 'Done',
      callback_data: 'task_done:task-1',
    });
    expect(mocks.updatedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: 'sending' }),
        expect.objectContaining({ publicationStatus: 'published' }),
        expect.objectContaining({
          status: 'sent',
          telegramMessageId: 100,
        }),
      ]),
    );
  });

  it('records a failed send with a scheduled retry time', async () => {
    const now = new Date('2026-09-21T00:00:00.000Z');
    mocks.selectResults.push(
      [{ id: 'delivery-1', taskId: 'task-1', attemptCount: 0 }],
      [taskMessage],
    );
    mocks.sendMessage.mockRejectedValue(new Error('Telegram unavailable'));

    const result = await dispatchDueTelegramTaskDeliveries(now);

    expect(result).toMatchObject({
      claimed: 1,
      sent: 0,
      failed: 1,
      failures: [{ taskId: 'task-1', error: 'Telegram unavailable' }],
    });
    expect(mocks.updatedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: 'failed',
          nextAttemptAt: new Date(now.getTime() + 60_000),
          lastError: 'Telegram unavailable',
        }),
      ]),
    );
  });

  it('sends an uploaded task image with the Telegram caption and Done callback', async () => {
    const now = new Date('2026-09-21T00:00:00.000Z');
    const imageUrl = 'https://res.cloudinary.com/emfs/image/upload/task.webp';
    mocks.selectResults.push(
      [{ id: 'delivery-1', taskId: 'task-1', attemptCount: 0 }],
      [{ ...taskMessage, imageUrl }],
      [{ id: 'task-1' }],
      [{ id: 'delivery-1' }],
    );
    mocks.returningResults.push([{ id: 'task-1' }]);
    mocks.sendPhoto.mockResolvedValue({
      chat: { id: Number(taskMessage.telegramChatId) },
      message_id: 101,
    });

    const result = await dispatchDueTelegramTaskDeliveries(now);

    expect(result).toMatchObject({ claimed: 1, sent: 1, failed: 0 });
    expect(mocks.sendPhoto).toHaveBeenCalledOnce();
    const [chatId, photo, options] = mocks.sendPhoto.mock.calls[0];
    expect(chatId).toBe(Number(taskMessage.telegramChatId));
    expect(photo).toBe(imageUrl);
    expect(options.caption).toContain('Read <b>pages 1–5</b>');
    expect(options.message_thread_id).toBe(24);
    expect(options.reply_markup.inline_keyboard[0][0].text).toBe('Done');
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });

  it('sends long task content separately from its image', async () => {
    const now = new Date('2026-09-21T00:00:00.000Z');
    mocks.selectResults.push(
      [{ id: 'delivery-1', taskId: 'task-1', attemptCount: 0 }],
      [
        {
          ...taskMessage,
          imageUrl: 'https://res.cloudinary.com/emfs/image/task.webp',
          stepContent: 'x'.repeat(1100),
        },
      ],
      [{ id: 'task-1' }],
      [{ id: 'delivery-1' }],
    );
    mocks.returningResults.push([{ id: 'task-1' }]);
    mocks.sendPhoto.mockResolvedValue({
      chat: { id: Number(taskMessage.telegramChatId) },
      message_id: 102,
    });
    mocks.sendMessage.mockResolvedValue({
      chat: { id: Number(taskMessage.telegramChatId) },
      message_id: 103,
    });

    const result = await dispatchDueTelegramTaskDeliveries(now);

    expect(result).toMatchObject({ claimed: 1, sent: 1, failed: 0 });
    expect(mocks.sendPhoto).toHaveBeenCalledOnce();
    expect(mocks.sendPhoto.mock.calls[0]?.[2]).toEqual({
      message_thread_id: 24,
    });
    expect(mocks.sendMessage).toHaveBeenCalledOnce();
    expect(mocks.sendMessage.mock.calls[0]?.[1]).toContain('x'.repeat(1100));
  });

  it('rejects invalid dispatch batch sizes before querying the database', async () => {
    await expect(
      dispatchDueTelegramTaskDeliveries(new Date(), 101),
    ).rejects.toThrow('Delivery batch size must be an integer from 1 to 100.');
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});

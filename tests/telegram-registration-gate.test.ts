import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({ db: {} }));

import {
  batches,
  batchAdmins,
  batchMemberships,
  paceGroups,
  telegramChats,
} from '@/db/schema';
import {
  validateBatchRegistrationGate,
  type DbOrTx,
} from '@/lib/services/batches/batch';

function createGateExecutor(counts: {
  admins: number;
  paceGroups: number;
  members: number;
  maxMembers: number;
  activeTelegramChats: number;
}) {
  return {
    select: vi.fn().mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: unknown) => ({
        where: vi.fn().mockImplementation(() => {
          if (table === batchAdmins) {
            return Promise.resolve([{ total: counts.admins }]);
          }
          if (table === paceGroups) {
            return Promise.resolve([{ total: counts.paceGroups }]);
          }
          if (table === batchMemberships) {
            return Promise.resolve([{ total: counts.members }]);
          }
          if (table === batches) {
            return Promise.resolve([{ maxMembers: counts.maxMembers }]);
          }
          if (table === telegramChats) {
            return Promise.resolve([{ total: counts.activeTelegramChats }]);
          }
          return Promise.resolve([]);
        }),
      })),
    })),
  } as unknown as DbOrTx;
}

describe('validateBatchRegistrationGate Telegram check', () => {
  it('throws TELEGRAM_NOT_CONNECTED when no active Telegram chat is linked', async () => {
    const executor = createGateExecutor({
      admins: 1,
      paceGroups: 1,
      members: 0,
      maxMembers: 10,
      activeTelegramChats: 0,
    });

    await expect(
      validateBatchRegistrationGate(
        '3f2b8f0e-6a52-4a7e-9c55-0d1d9f6a1111',
        executor,
      ),
    ).rejects.toMatchObject({ code: 'TELEGRAM_NOT_CONNECTED' });
  });

  it('passes when an active Telegram chat is linked along with other gate requirements', async () => {
    const executor = createGateExecutor({
      admins: 1,
      paceGroups: 1,
      members: 0,
      maxMembers: 10,
      activeTelegramChats: 1,
    });

    await expect(
      validateBatchRegistrationGate(
        '3f2b8f0e-6a52-4a7e-9c55-0d1d9f6a1111',
        executor,
      ),
    ).resolves.toBeUndefined();
  });
});

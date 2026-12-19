import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('@/db', () => {
  return {
    db: {
      select: vi.fn(),
      update: vi.fn(),
      transaction: vi.fn(),
    },
  };
});

import { db } from '@/db';
import {
  createPaceGroup,
  updatePaceGroup,
  archivePaceGroup,
  reactivatePaceGroup,
  PaceGroupError,
} from '@/lib/services/pace-groups/pace-group';

function createSelectChain(result: unknown[]) {
  return {
    from: () => ({
      where: () => ({
        limit: () => Promise.resolve(result),
      }),
      orderBy: () => Promise.resolve(result),
    }),
  };
}

function createTransactionSelectChain(result: unknown[]) {
  const chain = {
    from: () => chain,
    where: () => chain,
    limit: () => Promise.resolve(result),
    for: () => chain,
    then<TResult1 = unknown[], TResult2 = never>(
      onfulfilled?:
        ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?:
        ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return Promise.resolve(result).then(onfulfilled, onrejected);
    },
  };
  return chain;
}

describe('Pace Group Service', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('throws BATCH_NOT_FOUND when target batch does not exist', async () => {
    vi.mocked(db.transaction).mockImplementation((async (
      cb: (tx: unknown) => unknown,
    ) => {
      const tx = { select: () => createSelectChain([]) };
      return cb(tx);
    }) as never);

    await expect(
      createPaceGroup({
        batchId: '11111111-1111-1111-1111-111111111111',
        name: 'Group Alpha',
        minPages: 10,
        maxPages: 10,
        overridePlannedCount: false,
      }),
    ).rejects.toThrowError(PaceGroupError);
  });

  it('rejects a case-insensitive duplicate pace-group name in the same batch', async () => {
    const batchId = '11111111-1111-1111-1111-111111111111';
    const selectResults = [
      [{ id: batchId, paceGroupCount: 3 }],
      [{ id: '33333333-3333-3333-3333-333333333333' }],
    ];
    const select = vi.fn(() => createSelectChain(selectResults.shift() ?? []));

    vi.mocked(db.transaction).mockImplementation((async (
      cb: (tx: unknown) => unknown,
    ) => cb({ select })) as never);

    await expect(
      createPaceGroup({
        batchId,
        name: 'group alpha',
        minPages: 10,
        maxPages: 10,
        overridePlannedCount: false,
      }),
    ).rejects.toMatchObject({
      code: 'DUPLICATE_NAME',
      message:
        'A pace group with this name already exists in this batch. Please choose a different name.',
    });

    expect(select).toHaveBeenCalledTimes(2);
  });

  it('creates new groups with slot 1 as the current book', async () => {
    const batchId = '11111111-1111-1111-1111-111111111111';
    const slotId = '44444444-4444-4444-8444-444444444444';
    const results = [
      [{ id: batchId, paceGroupCount: 1 }],
      [],
      [{ id: slotId }],
      [{ id: '55555555-5555-4555-8555-555555555555' }],
      [{ existingCount: 0 }],
    ];
    const insertValues = vi.fn();
    const tx = {
      select: vi.fn(() => createTransactionSelectChain(results.shift() ?? [])),
      insert: vi.fn(() => ({
        values: insertValues.mockReturnValue({
          returning: () =>
            Promise.resolve([
              {
                id: '66666666-6666-4666-8666-666666666666',
                batchId,
                name: 'Group Alpha',
                minPages: 10,
                maxPages: 20,
                archived: false,
              },
            ]),
        }),
      })),
    };
    vi.mocked(db.transaction).mockImplementation((async (
      operation: (transaction: unknown) => unknown,
    ) => operation(tx)) as never);

    await createPaceGroup({
      batchId,
      name: 'Group Alpha',
      minPages: 10,
      maxPages: 20,
      overridePlannedCount: false,
    });

    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        activeCatalogSlotId: slotId,
      }),
    );
  });

  it('rejects a case-insensitive duplicate name when updating a pace group', async () => {
    const paceGroupId = '22222222-2222-2222-2222-222222222222';
    const existing = {
      id: paceGroupId,
      batchId: '11111111-1111-1111-1111-111111111111',
      name: 'Group Alpha',
      minPages: 10,
      maxPages: 10,
      activeCatalogSlotId: '44444444-4444-4444-4444-444444444444',
      archived: false,
    };
    vi.mocked(db.select)
      .mockReturnValueOnce(createSelectChain([existing]) as never)
      .mockReturnValueOnce(
        createSelectChain([
          { id: '33333333-3333-3333-3333-333333333333' },
        ]) as never,
      );

    await expect(
      updatePaceGroup({ paceGroupId, name: 'group beta' }),
    ).rejects.toMatchObject({
      code: 'DUPLICATE_NAME',
      message:
        'A pace group with this name already exists in this batch. Please choose a different name.',
    });

    expect(db.update).not.toHaveBeenCalled();
  });

  it('throws PACE_GROUP_NOT_FOUND when archiving non-existent group', async () => {
    vi.mocked(db.select).mockReturnValue(createSelectChain([]) as never);

    await expect(
      archivePaceGroup({ paceGroupId: '22222222-2222-2222-2222-222222222222' }),
    ).rejects.toThrowError('Pace group not found.');
  });

  it('reactivates an archived group when there is room in the batch plan', async () => {
    const paceGroupId = '22222222-2222-2222-2222-222222222222';
    const batchId = '11111111-1111-1111-1111-111111111111';
    const updatedGroup = {
      id: paceGroupId,
      batchId,
      name: 'Group Alpha',
      minPages: 10,
      maxPages: 20,
      archived: false,
    };
    const results: unknown[][] = [
      [{ id: paceGroupId, batchId, archived: true }],
      [{ paceGroupCount: 2 }],
      [{ existingCount: 1 }],
    ];
    const updateWhere = vi.fn(() => ({
      returning: () => Promise.resolve([updatedGroup]),
    }));
    const tx = {
      select: vi.fn(() =>
        createTransactionSelectChain(results.shift() ?? []),
      ),
      update: vi.fn(() => ({
        set: () => ({ where: updateWhere }),
      })),
    };
    vi.mocked(db.transaction).mockImplementation((async (
      operation: (transaction: unknown) => unknown,
    ) => operation(tx)) as never);

    const result = await reactivatePaceGroup({ paceGroupId });

    expect(result).toEqual(updatedGroup);
    expect(tx.update).toHaveBeenCalledOnce();
    expect(updateWhere).toHaveBeenCalledOnce();
  });

  it('does not reactivate an archived group when the active group limit is full', async () => {
    const paceGroupId = '22222222-2222-2222-2222-222222222222';
    const batchId = '11111111-1111-1111-1111-111111111111';
    const results: unknown[][] = [
      [{ id: paceGroupId, batchId, archived: true }],
      [{ paceGroupCount: 2 }],
      [{ existingCount: 2 }],
    ];
    const tx = {
      select: vi.fn(() =>
        createTransactionSelectChain(results.shift() ?? []),
      ),
      update: vi.fn(),
    };
    vi.mocked(db.transaction).mockImplementation((async (
      operation: (transaction: unknown) => unknown,
    ) => operation(tx)) as never);

    await expect(reactivatePaceGroup({ paceGroupId })).rejects.toMatchObject({
      code: 'PLANNED_COUNT_EXCEEDED',
    });
    expect(tx.update).not.toHaveBeenCalled();
  });

  it('rejects reactivating a group that is already active', async () => {
    const paceGroupId = '22222222-2222-2222-2222-222222222222';
    const batchId = '11111111-1111-1111-1111-111111111111';
    const tx = {
      select: vi.fn(() =>
        createTransactionSelectChain([
          { id: paceGroupId, batchId, archived: false },
        ]),
      ),
      update: vi.fn(),
    };
    vi.mocked(db.transaction).mockImplementation((async (
      operation: (transaction: unknown) => unknown,
    ) => operation(tx)) as never);

    await expect(reactivatePaceGroup({ paceGroupId })).rejects.toMatchObject({
      code: 'ALREADY_ACTIVE',
    });
    expect(tx.update).not.toHaveBeenCalled();
  });
});

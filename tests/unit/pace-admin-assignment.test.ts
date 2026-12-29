import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));

import { db } from '@/db';
import {
  assignPaceAdmin,
  listPaceAdminAssignments,
  removePaceAdminAssignment,
} from '@/lib/services/pace-groups/pace-admin-assignment';

type SelectChain = {
  from: () => SelectChain;
  where: () => SelectChain;
  innerJoin: () => SelectChain;
  leftJoin: () => SelectChain;
  for: () => SelectChain;
  limit: () => Promise<unknown[]>;
  orderBy: () => Promise<unknown[]>;
  then: Promise<unknown[]>['then'];
};

function createSelectChain(result: unknown[]): SelectChain {
  const chain: SelectChain = {
    from: () => chain,
    where: () => chain,
    innerJoin: () => chain,
    leftJoin: () => chain,
    for: () => chain,
    limit: () => Promise.resolve(result),
    orderBy: () => Promise.resolve(result),
    then: (onfulfilled, onrejected) =>
      Promise.resolve(result).then(onfulfilled, onrejected),
  };
  return chain;
}

function createTransaction(
  selectResults: unknown[][],
  insertResult: unknown[],
  insertError?: unknown,
) {
  let selectIndex = 0;
  const updateChain = {
    set: () => updateChain,
    where: () => Promise.resolve([]),
  };
  const deleteChain = {
    where: () => ({
      returning: () => Promise.resolve([{ id: 'assignment-1' }]),
    }),
  };
  return {
    select: () => createSelectChain(selectResults[selectIndex++] ?? []),
    update: () => updateChain,
    insert: () => ({
      values: () => ({
        returning: () => {
          if (insertError) throw insertError;
          return Promise.resolve(insertResult);
        },
      }),
    }),
    delete: () => deleteChain,
  };
}

const GROUP_ID = '44444444-4444-4444-4444-444444444444';
const PROFILE_ONE_ID = '33333333-3333-3333-3333-333333333333';
const PROFILE_TWO_ID = '22222222-2222-2222-2222-222222222222';
const ACTOR_ID = '11111111-1111-1111-1111-111111111111';

describe('Pace Admin Assignment Service', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('throws PACE_GROUP_NOT_FOUND when target pace group does not exist', async () => {
    vi.mocked(db.transaction).mockImplementation((async (
      callback: (tx: unknown) => unknown,
    ) => callback(createTransaction([[]], []))) as never);

    await expect(
      assignPaceAdmin(
        { profileId: PROFILE_ONE_ID, paceGroupId: GROUP_ID },
        ACTOR_ID,
      ),
    ).rejects.toMatchObject({ code: 'PACE_GROUP_NOT_FOUND' });
  });

  it('throws PROFILE_NOT_FOUND when assigned user profile does not exist', async () => {
    vi.mocked(db.transaction).mockImplementation((async (
      callback: (tx: unknown) => unknown,
    ) =>
      callback(
        createTransaction([[{ id: GROUP_ID }], [{ id: GROUP_ID }], []], []),
      )) as never);

    await expect(
      assignPaceAdmin(
        { profileId: PROFILE_ONE_ID, paceGroupId: GROUP_ID },
        ACTOR_ID,
      ),
    ).rejects.toMatchObject({ code: 'PROFILE_NOT_FOUND' });
  });

  it('allows different profiles to be assigned to the same group', async () => {
    let insertNumber = 0;
    vi.mocked(db.transaction).mockImplementation((async (
      callback: (tx: unknown) => unknown,
    ) => {
      insertNumber += 1;
      return callback(
        createTransaction(
          [
            [{ id: GROUP_ID }],
            [{ id: GROUP_ID }],
            [{ id: `profile-${insertNumber}` }],
            [],
          ],
          [
            {
              id: `assignment-${insertNumber}`,
              profileId: insertNumber === 1 ? PROFILE_ONE_ID : PROFILE_TWO_ID,
              paceGroupId: GROUP_ID,
            },
          ],
        ),
      );
    }) as never);

    const first = await assignPaceAdmin(
      { profileId: PROFILE_ONE_ID, paceGroupId: GROUP_ID },
      ACTOR_ID,
    );
    const second = await assignPaceAdmin(
      { profileId: PROFILE_TWO_ID, paceGroupId: GROUP_ID },
      ACTOR_ID,
    );

    expect(first.profileId).toBe(PROFILE_ONE_ID);
    expect(second.profileId).toBe(PROFILE_TWO_ID);
    expect(first.paceGroupId).toBe(GROUP_ID);
    expect(second.paceGroupId).toBe(GROUP_ID);
  });

  it('rejects a repeated profile/group assignment', async () => {
    vi.mocked(db.transaction).mockImplementation((async (
      callback: (tx: unknown) => unknown,
    ) =>
      callback(
        createTransaction(
          [
            [{ id: GROUP_ID }],
            [{ id: GROUP_ID }],
            [{ id: PROFILE_ONE_ID }],
            [{ id: 'existing-assignment' }],
          ],
          [],
        ),
      )) as never);

    await expect(
      assignPaceAdmin(
        { profileId: PROFILE_ONE_ID, paceGroupId: GROUP_ID },
        ACTOR_ID,
      ),
    ).rejects.toMatchObject({ code: 'DUPLICATE_ASSIGNMENT' });
  });

  it('maps a concurrent unique-constraint collision to a duplicate error', async () => {
    vi.mocked(db.transaction).mockImplementation((async (
      callback: (tx: unknown) => unknown,
    ) =>
      callback(
        createTransaction(
          [
            [{ id: GROUP_ID }],
            [{ id: GROUP_ID }],
            [{ id: PROFILE_ONE_ID }],
            [],
          ],
          [],
          {
            code: '23505',
            constraint: 'pace_admin_profile_group_unique',
          },
        ),
      )) as never);

    await expect(
      assignPaceAdmin(
        { profileId: PROFILE_ONE_ID, paceGroupId: GROUP_ID },
        ACTOR_ID,
      ),
    ).rejects.toMatchObject({ code: 'DUPLICATE_ASSIGNMENT' });
  });

  it('lists group-level admin details without duty or book fields', async () => {
    const createdAt = new Date('2026-12-01T10:00:00.000Z');
    vi.mocked(db.select)
      .mockReturnValueOnce(createSelectChain([{ id: GROUP_ID }]) as never)
      .mockReturnValueOnce(
        createSelectChain([
          {
            id: 'assignment-1',
            notes: null,
            createdAt,
            profileId: PROFILE_ONE_ID,
            firstName: 'First',
            fatherName: 'Last',
            email: 'admin@example.com',
          },
        ]) as never,
      );

    const result = await listPaceAdminAssignments({ paceGroupId: GROUP_ID });

    expect(result).toEqual([
      {
        id: 'assignment-1',
        notes: null,
        createdAt,
        profile: {
          id: PROFILE_ONE_ID,
          fullName: 'First Last',
          email: 'admin@example.com',
        },
      },
    ]);
  });

  it('deletes assignment when record exists during removal', async () => {
    const tx = createTransaction(
      [
        [{ id: 'assignment-1', paceGroupId: GROUP_ID }],
        [{ id: GROUP_ID }],
        [
          {
            id: 'assignment-1',
            profileId: PROFILE_ONE_ID,
            paceGroupId: GROUP_ID,
          },
        ],
      ],
      [],
    );
    vi.mocked(db.transaction).mockImplementation((async (
      callback: (executor: unknown) => unknown,
    ) => callback(tx)) as never);

    const result = await removePaceAdminAssignment({
      assignmentId: '55555555-5555-5555-5555-555555555555',
    });

    expect(result.id).toBe('assignment-1');
  });
});

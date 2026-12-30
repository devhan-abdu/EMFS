import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  select: vi.fn(),
  selectDistinctOn: vi.fn(),
  selectResults: [] as unknown[][],
  insertResults: [] as unknown[][],
  insertedValues: [] as Record<string, unknown>[],
  updatedValues: [] as Record<string, unknown>[],
}));

vi.mock('@/db', () => ({
  db: {
    transaction: mocks.transaction,
    select: mocks.select,
    selectDistinctOn: mocks.selectDistinctOn,
  },
}));
vi.mock('server-only', () => ({}));

import {
  getPaceGroupTaskWorkspaceData,
  manageTaskDelivery,
  saveCurriculumStepVersion,
  saveCurriculumTask,
} from '@/lib/services/curriculum/task-roadmap';

function queryBuilder<T>(rows: T[]) {
  const builder = {
    from: vi.fn(() => builder),
    innerJoin: vi.fn(() => builder),
    leftJoin: vi.fn(() => builder),
    where: vi.fn(() => builder),
    for: vi.fn(() => builder),
    orderBy: vi.fn(() => builder),
    limit: vi.fn(() => builder),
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

function insertBuilder() {
  const builder = {
    values: vi.fn((value: Record<string, unknown>) => {
      mocks.insertedValues.push(value);
      return builder;
    }),
    returning: vi.fn(() => queryBuilder(mocks.insertResults.shift() ?? [])),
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

function updateBuilder() {
  const builder = {
    set: vi.fn((value: Record<string, unknown>) => {
      mocks.updatedValues.push(value);
      return builder;
    }),
    where: vi.fn(() => builder),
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
  insert: vi.fn(() => insertBuilder()),
  update: vi.fn(() => updateBuilder()),
};

const group = {
  id: 'group-1',
  batchId: 'batch-1',
  activeCatalogSlotId: 'slot-1',
  minPages: 5,
  maxPages: 5,
  archived: false,
};

const step = {
  id: 'step-1',
  catalogSlotId: 'slot-1',
  paceSize: 5,
  stepNumber: 3,
  startPage: 11,
  endPage: 15,
  content: 'Shared task content',
  imageUrl: 'https://res.cloudinary.com/emfs/image/upload/shared.webp',
};

describe('task roadmap persistence', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.selectResults.length = 0;
    mocks.insertResults.length = 0;
    mocks.insertedValues.length = 0;
    mocks.updatedValues.length = 0;
    mocks.select.mockImplementation(() =>
      queryBuilder(mocks.selectResults.shift() ?? []),
    );
    mocks.selectDistinctOn.mockImplementation(() =>
      queryBuilder(mocks.selectResults.shift() ?? []),
    );
    tx.select.mockImplementation(() =>
      queryBuilder(mocks.selectResults.shift() ?? []),
    );
    tx.insert.mockImplementation(() => insertBuilder());
    tx.update.mockImplementation(() => updateBuilder());
    mocks.transaction.mockImplementation(
      async (operation: (transaction: typeof tx) => Promise<unknown>) =>
        operation(tx),
    );
  });

  it('loads one pace group and scopes the roadmap to that group', async () => {
    const workspaceGroup = {
      id: 'group-1',
      batchId: 'batch-1',
      name: 'Group One',
      minPages: 5,
      maxPages: 5,
    };
    const roadmapGroup = {
      ...workspaceGroup,
      archived: false,
      readingDays: [1, 2, 3, 4, 5, 6],
      attendanceDay: 0,
      activeCatalogSlotId: 'slot-1',
      bookId: 'book-1',
      bookTitle: 'A Book',
      pageCount: 100,
    };
    const bankStep = {
      id: 'step-1',
      catalogSlotId: 'slot-1',
      paceSize: 5,
      stepNumber: 1,
      version: 1,
      startPage: 1,
      endPage: 5,
      content: 'Shared task content',
      imageUrl: null,
    };
    const task = {
      taskId: 'task-1',
      paceGroupId: 'group-1',
      curriculumStepId: 'step-1',
      batchDayNumber: 1,
      scheduledDate: '2026-09-21',
      localCaptionOverride: null,
      localImageOverride: null,
      catalogSlotId: 'slot-1',
      publicationStatus: 'draft',
      publishedAt: null,
      stepNumber: 1,
      version: 1,
      startPage: 1,
      endPage: 5,
      content: 'Shared task content',
      bookTitle: 'A Book',
      deliveryId: null,
      deliveryStatus: null,
      attemptCount: null,
      nextAttemptAt: null,
      lastError: null,
    };
    mocks.selectResults.push(
      [workspaceGroup],
      [roadmapGroup],
      [task],
      [bankStep],
      [{ catalogSlotId: 'slot-1', paceSize: 5, stepNumber: 1, version: 1 }],
      [],
      [],
    );

    await expect(
      getPaceGroupTaskWorkspaceData('group-1', '2026-12-21'),
    ).resolves.toEqual({
      group: workspaceGroup,
      roadmapGroup: {
        ...roadmapGroup,
        bankSteps: [bankStep],
        versionsByStep: { 1: [1] },
        tasks: [task],
        todayStatus: {
          dateKey: '2026-12-21',
          weekday: 1,
          isBreakDay: false,
          breakTitle: null,
          breakEndDate: null,
          isAttendanceDay: false,
          isReadingDay: true,
          isBookCompleted: false,
          canPrepareTask: true,
          canPublishTask: true,
          canSendAttendanceReminder: false,
          blockReason: null,
        },
        todayAttendanceReminder: null,
        nextAttendanceNumber: 1,
        nextTask: {
          stepNumber: 1,
          batchDayNumber: 2,
          bankStep,
          startPage: 1,
          endPage: 5,
        },
      },
    });
  });

  it('returns no roadmap group when the selected group has no active book', async () => {
    const workspaceGroup = {
      id: 'group-1',
      batchId: 'batch-1',
      name: 'Group One',
      minPages: 5,
      maxPages: 5,
    };
    mocks.selectResults.push([workspaceGroup], []);

    await expect(getPaceGroupTaskWorkspaceData('group-1')).resolves.toEqual({
      group: workspaceGroup,
      roadmapGroup: null,
    });
  });

  it('returns null when the pace group does not exist', async () => {
    mocks.selectResults.push([]);

    await expect(
      getPaceGroupTaskWorkspaceData('missing-group'),
    ).resolves.toBeNull();
    expect(mocks.select).toHaveBeenCalledTimes(1);
  });

  it('creates a new curriculum version when editing an existing step', async () => {
    mocks.selectResults.push(
      [group],
      [],
      [{ pageCount: 100 }],
      [step],
      [{ version: 2 }],
    );
    mocks.insertResults.push([
      { ...step, version: 3, content: 'Updated task' },
    ]);

    const saved = await saveCurriculumStepVersion({
      batchId: group.batchId,
      paceGroupId: group.id,
      curriculumStepId: step.id,
      stepNumber: 99,
      startPage: 11,
      endPage: 15,
      content: 'Updated task',
      profileId: 'profile-1',
    });

    expect(saved).toMatchObject({ version: 3, content: 'Updated task' });
    expect(mocks.insertedValues[0]).toMatchObject({
      stepNumber: step.stepNumber,
      version: 3,
      startPage: 11,
      endPage: 15,
      content: 'Updated task',
    });
  });

  it('saves a draft without creating a Telegram delivery', async () => {
    const savedTask = { id: 'task-1', publicationStatus: 'draft' };
    mocks.selectResults.push(
      [group],
      [{ id: 'book-1', pageCount: 100 }],
      [group],
      [step],
      [],
      [savedTask],
    );
    mocks.insertResults.push([{ id: 'task-1' }]);

    const result = await saveCurriculumTask({
      batchId: group.batchId,
      paceGroupId: group.id,
      curriculumStepId: step.id,
      batchDayNumber: 1,
      scheduledDate: '2026-09-21',
      localCaptionOverride: '<b>Group-specific copy</b>',
      localImageOverride:
        'https://res.cloudinary.com/emfs/image/upload/group.webp',
    });

    expect(result).toEqual(savedTask);
    expect(mocks.insertedValues).toHaveLength(1);
    expect(mocks.insertedValues[0]).toMatchObject({
      publicationStatus: 'draft',
      batchDayNumber: 1,
      localCaptionOverride: '<b>Group-specific copy</b>',
      localImageOverride:
        'https://res.cloudinary.com/emfs/image/upload/group.webp',
    });
  });

  it('derives new task step, pages, and day in the service', async () => {
    const savedStep = {
      ...step,
      id: 'step-pioneer',
      stepNumber: 3,
      startPage: 11,
      endPage: 15,
      content: 'New task content',
      imageUrl: 'https://res.cloudinary.com/emfs/image/upload/new.webp',
    };
    const savedTask = { id: 'task-new', publicationStatus: 'draft' };
    mocks.selectResults.push(
      [group],
      [{ id: 'book-1', pageCount: 100 }],
      [{ stepNumber: 2, endPage: 10 }],
      [],
      [{ version: null }],
      [{ batchDayNumber: 2 }],
      [savedTask],
    );
    mocks.insertResults.push([savedStep], [{ id: 'task-new' }]);

    await expect(
      saveCurriculumTask({
        batchId: group.batchId,
        paceGroupId: group.id,
        scheduledDate: '2026-09-21',
        pioneerStep: {
          content: 'New task content',
          imageUrl: savedStep.imageUrl,
          profileId: 'profile-1',
        },
      }),
    ).resolves.toEqual(savedTask);

    expect(mocks.insertedValues[0]).toMatchObject({
      stepNumber: 3,
      version: 1,
      startPage: 11,
      endPage: 15,
    });
    expect(mocks.insertedValues[1]).toMatchObject({
      curriculumStepId: savedStep.id,
      batchDayNumber: 3,
    });
  });

  it('clears a local image override and falls back to the bank image', async () => {
    const existingTask = {
      id: 'task-existing',
      paceGroupId: group.id,
      publicationStatus: 'draft',
      localImageOverride:
        'https://res.cloudinary.com/emfs/image/upload/group.webp',
    };
    mocks.selectResults.push(
      [group],
      [{ id: 'book-1', pageCount: 100 }],
      [existingTask],
      [],
      [group],
      [step],
      [existingTask],
    );

    await saveCurriculumTask({
      batchId: group.batchId,
      paceGroupId: group.id,
      taskId: existingTask.id,
      curriculumStepId: step.id,
      batchDayNumber: 1,
      scheduledDate: '2026-09-21',
      clearLocalImageOverride: true,
    });

    expect(mocks.updatedValues[0]).toMatchObject({
      localImageOverride: null,
    });
  });

  it('creates a shared bank step and a draft when no template exists', async () => {
    const savedStep = {
      ...step,
      id: 'step-pioneer',
      stepNumber: 1,
      startPage: 1,
      endPage: 5,
      content: '<b>Read and reflect</b>',
      imageUrl: 'https://res.cloudinary.com/emfs/image/upload/pioneer.webp',
    };
    const savedTask = { id: 'task-pioneer', publicationStatus: 'draft' };
    mocks.selectResults.push(
      [group],
      [{ id: 'book-1', pageCount: 100 }],
      [],
      [],
      [{ version: null }],
      [],
      [savedTask],
    );
    mocks.insertResults.push([savedStep], [{ id: savedTask.id }]);

    await saveCurriculumTask({
      batchId: group.batchId,
      paceGroupId: group.id,
      batchDayNumber: 1,
      scheduledDate: '2026-09-21',
      pioneerStep: {
        stepNumber: 1,
        startPage: 1,
        endPage: 5,
        content: '<b>Read and reflect</b>',
        imageUrl: savedStep.imageUrl,
        profileId: 'profile-1',
      },
    });

    expect(mocks.insertedValues[0]).toMatchObject({
      stepNumber: 1,
      version: 1,
      startPage: 1,
      endPage: 5,
      imageUrl: savedStep.imageUrl,
      createdBy: 'profile-1',
    });
    expect(mocks.insertedValues[1]).toMatchObject({
      curriculumStepId: savedStep.id,
      publicationStatus: 'draft',
      localImageOverride: null,
    });
  });

  it('resets retry state when an administrator retries a failed delivery', async () => {
    mocks.selectResults.push(
      [{ id: 'task-3', paceGroupId: group.id }],
      [group],
      [{ id: 'delivery-3', status: 'failed' }],
    );

    await expect(
      manageTaskDelivery({
        batchId: group.batchId,
        paceGroupId: group.id,
        taskId: 'task-3',
        intent: 'retry',
      }),
    ).resolves.toBe('Task delivery queued for retry.');

    expect(mocks.updatedValues[0]).toMatchObject({
      status: 'pending',
      attemptCount: 0,
      leaseExpiresAt: null,
      lastError: null,
    });
    expect(mocks.updatedValues[0].nextAttemptAt).toBeInstanceOf(Date);
  });

  it('only allows publishing the task prepared for today', async () => {
    mocks.selectResults.push(
      [
        {
          id: 'task-old',
          paceGroupId: group.id,
          publicationStatus: 'draft',
          scheduledDate: '2000-01-01',
        },
      ],
      [group],
      [],
    );

    await expect(
      manageTaskDelivery({
        batchId: group.batchId,
        paceGroupId: group.id,
        taskId: 'task-old',
        intent: 'publish_now',
      }),
    ).rejects.toThrow('Only today’s prepared task can be published here.');

    expect(mocks.updatedValues).toHaveLength(0);
    expect(mocks.insertedValues).toHaveLength(0);
  });
});

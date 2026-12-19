import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveTodayTask } from '../lib/services/curriculum/resolve-today-task';

const mocks = vi.hoisted(() => ({
  findPaceGroup: vi.fn(),
  findBook: vi.fn(),
  findLastTask: vi.fn(),
  findCurriculumStep: vi.fn(),
}));

vi.mock('@/db', () => ({
  db: {
    query: {
      paceGroups: { findFirst: mocks.findPaceGroup },
      books: { findFirst: mocks.findBook },
      batchDailyTasks: { findFirst: mocks.findLastTask },
      curriculumSteps: { findFirst: mocks.findCurriculumStep },
    },
  },
}));

describe('resolveTodayTask', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findPaceGroup.mockResolvedValue({
      id: 'group-1',
      activeCatalogSlotId: 'slot-2',
      minPages: 5,
      maxPages: 5,
    });
    mocks.findBook.mockResolvedValue({
      id: 'edition-2-en',
      catalogSlotId: 'slot-2',
      pageCount: 100,
    });
    mocks.findLastTask.mockResolvedValue(null);
  });

  it('uses the active catalog slot and the step page range for the next task', async () => {
    const step = {
      id: 'step-slot-2-pace-5-day-1',
      catalogSlotId: 'slot-2',
      paceSize: 5,
      stepNumber: 1,
      version: 1,
      startPage: 1,
      endPage: 5,
      content: 'Read pages 1–5',
    };
    mocks.findCurriculumStep.mockResolvedValueOnce(step);

    const result = await resolveTodayTask('group-1');

    expect(result).toMatchObject({
      isPioneer: false,
      stepNumber: 1,
      book: { id: 'edition-2-en' },
      step,
      range: { startPage: 1, endPage: 5 },
    });
    expect(mocks.findCurriculumStep).toHaveBeenCalledTimes(1);
  });

  it('suggests the first five pages when no shared step exists', async () => {
    mocks.findCurriculumStep.mockResolvedValueOnce(null);

    const result = await resolveTodayTask('group-1');

    expect(result).toMatchObject({
      isPioneer: true,
      stepNumber: 1,
      suggestedRange: { startPage: 1, endPage: 5 },
    });
  });
});

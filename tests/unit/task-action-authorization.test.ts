import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  requirePaceGroupAccess: vi.fn(),
  saveCurriculumStepVersion: vi.fn(),
  saveCurriculumTask: vi.fn(),
  manageTaskDelivery: vi.fn(),
  dispatchDueTelegramTaskDeliveries: vi.fn(),
  createAndPublishPioneerTask: vi.fn(),
  publishFollowerTask: vi.fn(),
  uploadCoverImage: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/authorize', () => ({
  ADMIN_ROLES: ['batch_admin', 'pace_admin', 'super_admin'],
  AuthzError: class AuthzError extends Error {},
  requireRole: mocks.requireRole,
  requirePaceGroupAccess: mocks.requirePaceGroupAccess,
}));
vi.mock('@/lib/services/curriculum/task-roadmap', () => ({
  getCurriculumStepVersion: vi.fn(),
  saveCurriculumStepVersion: mocks.saveCurriculumStepVersion,
  saveCurriculumTask: mocks.saveCurriculumTask,
  manageTaskDelivery: mocks.manageTaskDelivery,
}));
vi.mock('@/lib/services/catalog/cloudinary', () => ({
  isTrustedUploadedImageUrl: vi.fn(() => true),
}));
vi.mock('@/lib/services/telegram/task-delivery', () => ({
  dispatchDueTelegramTaskDeliveries: mocks.dispatchDueTelegramTaskDeliveries,
}));
vi.mock('@/lib/services/catalog/upload-cover-image', () => ({
  uploadCoverImage: mocks.uploadCoverImage,
}));
vi.mock('@/lib/services/curriculum/publish-pioneer-task', () => ({
  createAndPublishPioneerTask: mocks.createAndPublishPioneerTask,
}));
vi.mock('@/lib/services/curriculum/publish-follower-task', () => ({
  publishFollowerTask: mocks.publishFollowerTask,
}));

import {
  publishFollowerTaskAction,
  publishPioneerTaskAction,
} from '@/actions/curriculum-task';
import {
  manageTaskDeliveryAction,
  saveCurriculumStepVersionAction,
  saveCurriculumTaskAction,
} from '@/actions/task-roadmap';

describe('task actions authorization', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('requires an uploaded image when creating a pioneer task', async () => {
    mocks.requireRole.mockResolvedValue({ profile: { id: 'profile-1' } });
    const formData = new FormData();
    formData.set('batchId', '00000000-0000-4000-8000-000000000001');
    formData.set('paceGroupId', '00000000-0000-4000-8000-000000000002');
    formData.set('stepNumber', '1');
    formData.set('startPage', '1');
    formData.set('endPage', '5');
    formData.set('content', 'Read these pages.');
    formData.set('batchDayNumber', '1');
    formData.set('scheduledDate', '2026-09-21');
    formData.set('intent', 'draft');

    await expect(saveCurriculumTaskAction(null, formData)).resolves.toEqual({
      ok: false,
      error: 'Upload a task image before saving.',
    });

    expect(mocks.uploadCoverImage).not.toHaveBeenCalled();
    expect(mocks.saveCurriculumTask).not.toHaveBeenCalled();
  });

  it('forwards a catalog-uploaded image for pioneer tasks', async () => {
    mocks.requireRole.mockResolvedValue({ profile: { id: 'profile-1' } });
    mocks.uploadCoverImage.mockResolvedValue({
      ok: true,
      data: { url: 'https://res.cloudinary.com/emfs/image/upload/task.webp' },
    });
    const formData = new FormData();
    formData.set('batchId', '00000000-0000-4000-8000-000000000001');
    formData.set('paceGroupId', '00000000-0000-4000-8000-000000000002');
    formData.set('stepNumber', '1');
    formData.set('startPage', '1');
    formData.set('endPage', '5');
    formData.set('content', 'Read these pages.');
    formData.set('batchDayNumber', '1');
    formData.set('scheduledDate', '2026-09-21');
    formData.set('intent', 'draft');
    formData.set(
      'cover',
      new File([new Uint8Array([1, 2, 3])], 'task.webp', {
        type: 'image/webp',
      }),
    );

    await expect(
      saveCurriculumTaskAction(null, formData),
    ).resolves.toMatchObject({
      ok: true,
    });

    expect(mocks.uploadCoverImage).toHaveBeenCalledWith({
      body: new Uint8Array([1, 2, 3]),
      declaredType: 'image/webp',
    });
    expect(mocks.saveCurriculumTask).toHaveBeenCalledWith(
      expect.objectContaining({
        pioneerStep: expect.objectContaining({
          imageUrl: 'https://res.cloudinary.com/emfs/image/upload/task.webp',
          profileId: 'profile-1',
        }),
      }),
    );
  });

  it('forwards the request to clear a follower task image override', async () => {
    mocks.requireRole.mockResolvedValue({ profile: { id: 'profile-1' } });
    const formData = new FormData();
    formData.set('batchId', '00000000-0000-4000-8000-000000000001');
    formData.set('paceGroupId', '00000000-0000-4000-8000-000000000002');
    formData.set('curriculumStepId', '00000000-0000-4000-8000-000000000003');
    formData.set('batchDayNumber', '1');
    formData.set('scheduledDate', '2026-09-21');
    formData.set('clearLocalImageOverride', 'true');
    formData.set('intent', 'draft');

    await saveCurriculumTaskAction(null, formData);

    expect(mocks.saveCurriculumTask).toHaveBeenCalledWith(
      expect.objectContaining({
        clearLocalImageOverride: true,
        localImageOverride: undefined,
      }),
    );
  });

  it('requires a task-management role before parsing each task mutation', async () => {
    const forbidden = new Error('Forbidden');
    mocks.requireRole.mockRejectedValue(forbidden);
    const formData = new FormData();

    await expect(saveCurriculumStepVersionAction(null, formData)).rejects.toBe(
      forbidden,
    );
    await expect(saveCurriculumTaskAction(null, formData)).rejects.toBe(
      forbidden,
    );
    await expect(manageTaskDeliveryAction(null, formData)).rejects.toBe(
      forbidden,
    );
    await expect(publishPioneerTaskAction({})).rejects.toBe(forbidden);
    await expect(publishFollowerTaskAction({})).rejects.toBe(forbidden);

    expect(mocks.requireRole).toHaveBeenCalledTimes(5);
    expect(mocks.requireRole).toHaveBeenCalledWith([
      'batch_admin',
      'pace_admin',
      'super_admin',
    ]);
    expect(mocks.requirePaceGroupAccess).not.toHaveBeenCalled();
    expect(mocks.saveCurriculumStepVersion).not.toHaveBeenCalled();
    expect(mocks.saveCurriculumTask).not.toHaveBeenCalled();
    expect(mocks.manageTaskDelivery).not.toHaveBeenCalled();
    expect(mocks.createAndPublishPioneerTask).not.toHaveBeenCalled();
    expect(mocks.publishFollowerTask).not.toHaveBeenCalled();
  });

  it('scopes batch-admin task management to the authorized pace group', async () => {
    const batchId = '00000000-0000-4000-8000-000000000001';
    const paceGroupId = '00000000-0000-4000-8000-000000000002';
    const taskId = '00000000-0000-4000-8000-000000000003';
    mocks.requireRole.mockResolvedValue({ profile: { id: 'batch-admin' } });
    mocks.requirePaceGroupAccess.mockResolvedValue({
      profile: { id: 'batch-admin' },
    });
    mocks.manageTaskDelivery.mockResolvedValue(
      'Task queued for immediate Telegram publishing.',
    );
    mocks.dispatchDueTelegramTaskDeliveries.mockResolvedValue({
      claimed: 1,
      sent: 1,
      failed: 0,
      failures: [],
    });
    const formData = new FormData();
    formData.set('batchId', batchId);
    formData.set('paceGroupId', paceGroupId);
    formData.set('taskId', taskId);
    formData.set('intent', 'publish_now');

    await expect(manageTaskDeliveryAction(null, formData)).resolves.toEqual({
      ok: true,
      message: 'Task published to Telegram.',
    });

    expect(mocks.requireRole).toHaveBeenCalledWith([
      'batch_admin',
      'pace_admin',
      'super_admin',
    ]);
    expect(mocks.requirePaceGroupAccess).toHaveBeenCalledWith(paceGroupId);
    expect(mocks.manageTaskDelivery).toHaveBeenCalledWith({
      batchId,
      paceGroupId,
      taskId,
      intent: 'publish_now',
    });
    expect(mocks.dispatchDueTelegramTaskDeliveries).toHaveBeenCalledWith(
      expect.any(Date),
      1,
      taskId,
    );
  });
});

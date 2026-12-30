'use server';

import { revalidatePath } from 'next/cache';

import {
  ADMIN_ROLES,
  requirePaceGroupAccess,
  requireRole,
} from '@/lib/auth/authorize';
import {
  cleanupOrphanedTaskImage,
  getCurriculumStepVersion,
  manageTaskDelivery,
  saveCurriculumStepVersion,
  saveCurriculumTask,
} from '@/lib/services/curriculum/task-roadmap';
import { dispatchDueTelegramTaskDeliveries } from '@/lib/services/telegram/task-delivery';
import { uploadCoverImage } from '@/lib/services/catalog/upload-cover-image';
import {
  curriculumStepSchema,
  curriculumTaskSchema,
  fetchStepVersionSchema,
  manageTaskSchema,
} from '@/lib/validations/curriculum';

export type TaskRoadmapActionState = {
  ok: boolean;
  message?: string;
  error?: string;
} | null;

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Unexpected task roadmap error.';
}

function revalidateRoadmap(batchId: string, paceGroupId: string) {
  revalidatePath(`/admin/b/${batchId}`);
  revalidatePath(`/admin/g/${paceGroupId}/task`);
}

async function cleanupUploadedImage(url: string) {
  try {
    await cleanupOrphanedTaskImage(url);
  } catch (error) {
    console.error('Unable to verify uploaded task image cleanup', {
      code: 'TASK_IMAGE_CLEANUP_CHECK_FAILED',
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
  }
}

export async function saveCurriculumStepVersionAction(
  _previousState: TaskRoadmapActionState,
  formData: FormData,
): Promise<TaskRoadmapActionState> {
  const user = await requireRole(ADMIN_ROLES);
  const parsed = curriculumStepSchema.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message };
  }

  let uploadedImageUrl: string | undefined;
  try {
    await requirePaceGroupAccess(parsed.data.paceGroupId);
    if (parsed.data.startPage > parsed.data.endPage) {
      return {
        ok: false,
        error: 'End page must be greater than or equal to start page.',
      };
    }

    const imageFile = formData.get('cover');
    if (imageFile instanceof File && imageFile.size > 0) {
      const upload = await uploadCoverImage({
        body: new Uint8Array(await imageFile.arrayBuffer()),
        declaredType: imageFile.type,
      });
      if (!upload.ok) {
        return {
          ok: false,
          error:
            upload.errors[0]?.message ?? 'Task image could not be uploaded.',
        };
      }
      uploadedImageUrl = upload.data.url;
    }

    await saveCurriculumStepVersion({
      ...parsed.data,
      curriculumStepId: parsed.data.curriculumStepId,
      imageUrl: uploadedImageUrl,
      profileId: user.profile.id,
    });
    revalidateRoadmap(parsed.data.batchId, parsed.data.paceGroupId);
    return { ok: true, message: 'A new curriculum step version was saved.' };
  } catch (error) {
    if (uploadedImageUrl) await cleanupUploadedImage(uploadedImageUrl);
    return { ok: false, error: getErrorMessage(error) };
  }
}

export async function saveCurriculumTaskAction(
  _previousState: TaskRoadmapActionState,
  formData: FormData,
): Promise<TaskRoadmapActionState> {
  const user = await requireRole(ADMIN_ROLES);
  const parsed = curriculumTaskSchema.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message };
  }

  let uploadedImageUrl: string | undefined;
  try {
    await requirePaceGroupAccess(parsed.data.paceGroupId);
    const { stepNumber, startPage, endPage, content, ...taskInput } =
      parsed.data;
    const isPioneerCreation = !taskInput.taskId && !taskInput.curriculumStepId;
    if (isPioneerCreation && !content) {
      return { ok: false, error: 'Enter task content.' };
    }

    const imageFile = formData.get('cover');
    if (imageFile instanceof File && imageFile.size > 0) {
      const upload = await uploadCoverImage({
        body: new Uint8Array(await imageFile.arrayBuffer()),
        declaredType: imageFile.type,
      });
      if (!upload.ok) {
        return {
          ok: false,
          error:
            upload.errors[0]?.message ?? 'Task image could not be uploaded.',
        };
      }
      uploadedImageUrl = upload.data.url;
    }

    let pioneerStep: Parameters<typeof saveCurriculumTask>[0]['pioneerStep'];
    if (isPioneerCreation) {
      if (!uploadedImageUrl) {
        return { ok: false, error: 'Upload a task image before saving.' };
      }
      pioneerStep = {
        stepNumber,
        startPage,
        endPage,
        content: content ?? '',
        imageUrl: uploadedImageUrl,
        profileId: user.profile.id,
      };
    }
    await saveCurriculumTask({
      ...taskInput,
      localCaptionOverride: content ?? taskInput.localCaptionOverride,
      localImageOverride:
        taskInput.taskId || taskInput.curriculumStepId
          ? uploadedImageUrl
          : undefined,
      clearLocalImageOverride: taskInput.clearLocalImageOverride,
      pioneerStep,
    });
    revalidateRoadmap(taskInput.batchId, taskInput.paceGroupId);
    return {
      ok: true,
      message: 'Task saved.',
    };
  } catch (error) {
    if (uploadedImageUrl) await cleanupUploadedImage(uploadedImageUrl);
    return { ok: false, error: getErrorMessage(error) };
  }
}

export async function manageTaskDeliveryAction(
  _previousState: TaskRoadmapActionState,
  formData: FormData,
): Promise<TaskRoadmapActionState> {
  await requireRole(ADMIN_ROLES);
  const parsed = manageTaskSchema.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message };
  }

  try {
    await requirePaceGroupAccess(parsed.data.paceGroupId);
    const message = await manageTaskDelivery(parsed.data);
    if (
      parsed.data.intent === 'publish_now' ||
      parsed.data.intent === 'retry'
    ) {
      const delivery = await dispatchDueTelegramTaskDeliveries(
        new Date(),
        1,
        parsed.data.taskId,
      );
      if (delivery.sent !== 1) {
        const failure = delivery.failures[0]?.error;
        revalidateRoadmap(parsed.data.batchId, parsed.data.paceGroupId);
        throw new Error(
          failure ??
            'The task was not published. It may already be processing; refresh and check its status.',
        );
      }
    }
    revalidateRoadmap(parsed.data.batchId, parsed.data.paceGroupId);
    return {
      ok: true,
      message:
        parsed.data.intent === 'publish_now' || parsed.data.intent === 'retry'
          ? 'Task published to Telegram.'
          : message,
    };
  } catch (error) {
    return { ok: false, error: getErrorMessage(error) };
  }
}

export type FetchStepVersionResult =
  | {
      ok: true;
      step: Awaited<ReturnType<typeof getCurriculumStepVersion>>;
    }
  | { ok: false; error: string };

export async function fetchCurriculumStepVersionAction(input: {
  paceGroupId: string;
  stepNumber: number;
  version: number;
}): Promise<FetchStepVersionResult> {
  await requireRole(ADMIN_ROLES);
  const parsed = fetchStepVersionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid step version request.',
    };
  }

  try {
    await requirePaceGroupAccess(parsed.data.paceGroupId);
    const step = await getCurriculumStepVersion(parsed.data);
    return { ok: true, step };
  } catch (error) {
    return { ok: false, error: getErrorMessage(error) };
  }
}

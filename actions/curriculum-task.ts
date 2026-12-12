'use server';

import { revalidatePath } from 'next/cache';

import {
  ADMIN_ROLES,
  AuthzError,
  requirePaceGroupAccess,
  requireRole,
} from '@/lib/auth/authorize';
import { createAndPublishPioneerTask } from '@/lib/services/curriculum/publish-pioneer-task';
import { publishFollowerTask } from '@/lib/services/curriculum/publish-follower-task';
import {
  followerTaskSchema,
  pioneerTaskSchema,
} from '@/lib/validations/curriculum';

function normalizeOptionalString(value: string | undefined) {
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

export async function publishPioneerTaskAction(rawInput: unknown) {
  await requireRole(ADMIN_ROLES);
  const parsed = pioneerTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false as const,
      errors: parsed.error.flatten(),
    };
  }

  try {
    await requirePaceGroupAccess(parsed.data.paceGroupId);

    if (parsed.data.startPage > parsed.data.endPage) {
      return {
        ok: false as const,
        errors: {
          formErrors: ['endPage must be greater than or equal to startPage.'],
          fieldErrors: {
            startPage: ['endPage must be greater than or equal to startPage.'],
            endPage: ['endPage must be greater than or equal to startPage.'],
          },
        },
      };
    }

    const result = await createAndPublishPioneerTask({
      ...parsed.data,
      content: parsed.data.content.trim(),
      imageUrl: normalizeOptionalString(parsed.data.imageUrl),
    });

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath(`/admin/g/${parsed.data.paceGroupId}/task`);

    return {
      ok: true as const,
      data: result,
    };
  } catch (error) {
    if (
      error instanceof AuthzError ||
      (error instanceof Error && error.name === 'AuthzError')
    ) {
      return {
        ok: false as const,
        errors: {
          formErrors: [error instanceof Error ? error.message : 'Forbidden'],
          fieldErrors: {},
        },
      };
    }

    return {
      ok: false as const,
      errors: {
        formErrors: [
          error instanceof Error
            ? error.message
            : 'An unexpected error occurred.',
        ],
        fieldErrors: {},
      },
    };
  }
}

export async function publishFollowerTaskAction(rawInput: unknown) {
  await requireRole(ADMIN_ROLES);
  const parsed = followerTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false as const,
      errors: parsed.error.flatten(),
    };
  }

  try {
    await requirePaceGroupAccess(parsed.data.paceGroupId);

    const result = await publishFollowerTask({
      ...parsed.data,
      contentOverride: normalizeOptionalString(parsed.data.contentOverride),
    });

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath(`/admin/g/${parsed.data.paceGroupId}/task`);

    return {
      ok: true as const,
      data: result,
    };
  } catch (error) {
    if (
      error instanceof AuthzError ||
      (error instanceof Error && error.name === 'AuthzError')
    ) {
      return {
        ok: false as const,
        errors: {
          formErrors: [error instanceof Error ? error.message : 'Forbidden'],
          fieldErrors: {},
        },
      };
    }

    return {
      ok: false as const,
      errors: {
        formErrors: [
          error instanceof Error
            ? error.message
            : 'An unexpected error occurred.',
        ],
        fieldErrors: {},
      },
    };
  }
}

export const createPioneerTaskAction = publishPioneerTaskAction;
export const createFollowerTaskAction = publishFollowerTaskAction;

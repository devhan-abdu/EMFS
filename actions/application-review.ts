'use server';

import { revalidatePath } from 'next/cache';

import { AuthzError, requireBatchAccess } from '@/lib/auth/authorize';
import { reviewApplicationSchema } from '@/lib/validations/application';
import {
  getApplicationById,
  reviewApplication,
  ApplicationReviewError,
  type ReviewApplicationResult,
} from '@/lib/services/application/application-review';

type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      errors: { formErrors: string[]; fieldErrors: Record<string, string[]> };
    };

export async function reviewApplicationAction(
  input: unknown,
): Promise<ActionResult<ReviewApplicationResult>> {
  const parsed = reviewApplicationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.flatten() };
  }

  try {
    const app = await getApplicationById(parsed.data.applicationId);

    if (!app) {
      return {
        ok: false,
        errors: { formErrors: ['Application not found.'], fieldErrors: {} },
      };
    }

    const currentUser = await requireBatchAccess(app.batchId);

    const result = await reviewApplication(
      parsed.data.applicationId,
      parsed.data.decision,
      currentUser.profile.id,
    );
    revalidatePath(`/admin/b/${app.batchId}/applications`);
    revalidatePath('/admin/platform/applications');
    return { ok: true, data: result };
  } catch (e) {
    if (e instanceof AuthzError) {
      return {
        ok: false,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    if (e instanceof ApplicationReviewError) {
      return {
        ok: false,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    return {
      ok: false,
      errors: { formErrors: [(e as Error).message], fieldErrors: {} },
    };
  }
}

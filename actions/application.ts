'use server';

import { getCurrentUser } from '@/lib/auth/session';

import {
  createApplicationSchema,
  type FormState,
} from '@/lib/validations/application';

import {
  createApplication,
  ApplicationError,
} from '@/lib/services/application/application';

const str = (fd: FormData, key: string) => {
  const value = fd.get(key);

  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};

export async function submitApplicationAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const choice = str(formData, 'paceChoice');
  const requestedPagesPerDay = str(formData, 'requestedPagesPerDay');

  const values: NonNullable<FormState['values']> = {
    batchId: str(formData, 'batchId') ?? '',
    firstName: str(formData, 'firstName') ?? '',
    fatherName: str(formData, 'fatherName') ?? '',
    grandfatherName: str(formData, 'grandfatherName'),
    phoneNumber: str(formData, 'phoneNumber') ?? '',
    preferredPaceGroupId: choice && choice !== 'none' ? choice : undefined,
    requestedPagesPerDay:
      !choice || choice === 'none'
        ? requestedPagesPerDay === undefined
          ? undefined
          : Number(requestedPagesPerDay)
        : undefined,
  };

  const currentUser = await getCurrentUser();

  if (!currentUser || currentUser.via !== 'telegram') {
    return {
      values,
      errors: null,
      formError: 'Please open EMFSC through Telegram.',
      success: false,
    };
  }

  const applicationInput = {
    batchId: values.batchId,
    firstName: values.firstName,
    fatherName: values.fatherName,
    grandfatherName: values.grandfatherName,
    phoneNumber: values.phoneNumber,
    preferredPaceGroupId: values.preferredPaceGroupId,
    requestedPagesPerDay: values.requestedPagesPerDay,
  };

  const result = createApplicationSchema.safeParse(applicationInput);

  if (!result.success) {
    return {
      values,
      errors: result.error.flatten().fieldErrors,
      formError: null,
      success: false,
    };
  }

  try {
    await createApplication(currentUser.profile.id, result.data);

    return {
      values: {},
      errors: null,
      formError: null,
      success: true,
    };
  } catch (error) {
    if (error instanceof ApplicationError) {
      return {
        values,
        errors: null,
        formError: error.message,
        success: false,
      };
    }

    console.error('Unhandled application error:', error);

    return {
      values,
      errors: null,
      formError: 'Unable to submit your application. Please try again.',
      success: false,
    };
  }
}

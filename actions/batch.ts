'use server';

import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/authorize';
import {
  TELEGRAM_TOPIC_SYNC_MODES,
  type TelegramTopicSyncMode,
} from '@/db/schema/telegram-topic-sync-mode';
import { createBatchSchema } from '@/lib/validations/batch';
import {
  createBatch,
  BatchError,
  updateBatch,
  type CreateBatchResult,
} from '@/lib/services/batches/batch';

export type CreateBatchFormFields = {
  name?: string;
  maxMembers?: number;
  paceGroupCount?: number;
  startDate?: string;
  readingDays?: number[];
  attendanceDay?: number;
  attendanceTime?: string;
  telegramTopicSyncMode?: TelegramTopicSyncMode;
  adminIds?: string[];
};
export type CreateBatchActionState = {
  ok: boolean;
  errors?: {
    formErrors: string[];
    fieldErrors: Record<string, string[]>;
  };
  data?: CreateBatchResult;
  fields?: CreateBatchFormFields;
} | null;

function getTopicSyncMode(value: unknown): TelegramTopicSyncMode | undefined {
  return TELEGRAM_TOPIC_SYNC_MODES.find((mode) => mode === value);
}

function parseNumber(val: FormDataEntryValue | null): number | undefined {
  if (val === null || val === '') return undefined;
  const num = Number(val);
  return Number.isNaN(num) ? undefined : num;
}

function parseReadingDays(formData: FormData): number[] {
  return formData
    .getAll('readingDays')
    .map((val) => (typeof val === 'string' && val !== '' ? Number(val) : NaN))
    .filter((num) => Number.isInteger(num));
}

function parseBatchForm(formData: FormData, includeId: boolean) {
  const adminIds = formData
    .getAll('adminIds')
    .filter(
      (value): value is string => typeof value === 'string' && value.length > 0,
    );
  const readingDays = parseReadingDays(formData);
  const attendanceDay = parseNumber(formData.get('attendanceDay'));
  const attendanceTimeRaw = formData.get('attendanceTime');
  const attendanceTime =
    typeof attendanceTimeRaw === 'string' && attendanceTimeRaw.trim() !== ''
      ? attendanceTimeRaw.trim()
      : undefined;

  return {
    ...(includeId ? { id: formData.get('id') } : {}),
    name: formData.get('name'),
    maxMembers: parseNumber(formData.get('maxMembers')),
    paceGroupCount: parseNumber(formData.get('paceGroupCount')),
    startDate: formData.get('startDate') || undefined,
    readingDays,
    ...(attendanceDay !== undefined ? { attendanceDay } : {}),
    ...(attendanceTime !== undefined ? { attendanceTime } : {}),
    telegramTopicSyncMode: formData.get('telegramTopicSyncMode'),
    ...(adminIds.length > 0 ? { adminIds } : {}),
  };
}

export async function createBatchAction(
  _prevState: CreateBatchActionState,
  formData: FormData,
): Promise<CreateBatchActionState> {
  const currentUser = await requireRole(['super_admin']);

  const raw = parseBatchForm(formData, false);
  const parsed = createBatchSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.flatten(),
      fields: {
        name: typeof raw.name === 'string' ? raw.name : undefined,
        maxMembers: raw.maxMembers,
        paceGroupCount: raw.paceGroupCount,
        startDate:
          typeof raw.startDate === 'string' ? raw.startDate : undefined,
        readingDays: raw.readingDays,
        attendanceDay: raw.attendanceDay,
        attendanceTime: raw.attendanceTime,
        telegramTopicSyncMode: getTopicSyncMode(raw.telegramTopicSyncMode),
        adminIds: raw.adminIds,
      },
    };
  }

  let result: CreateBatchResult;

  try {
    result = await createBatch(currentUser.profile.id, parsed.data);
  } catch (e) {
    if (e instanceof BatchError) {
      return {
        ok: false,
        errors: {
          formErrors: [e.message],
          fieldErrors: {},
        },
      };
    }

    return {
      ok: false,
      errors: {
        formErrors: [e instanceof Error ? e.message : 'Something went wrong'],
        fieldErrors: {},
      },
    };
  }

  revalidatePath('/admin/platform/batches');
  revalidatePath('/admin');
  revalidatePath('/');
  revalidatePath('/batches');

  return {
    ok: true,
    data: result,
  };
}

export async function updateBatchAction(
  _prevState: CreateBatchActionState,
  formData: FormData,
): Promise<CreateBatchActionState> {
  const currentUser = await requireRole(['super_admin']);

  const raw = parseBatchForm(formData, true);
  const parsed = createBatchSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.flatten(),
      fields: {
        name: typeof raw.name === 'string' ? raw.name : undefined,
        maxMembers: raw.maxMembers,
        paceGroupCount: raw.paceGroupCount,
        startDate:
          typeof raw.startDate === 'string' ? raw.startDate : undefined,
        readingDays: raw.readingDays,
        attendanceDay: raw.attendanceDay,
        attendanceTime: raw.attendanceTime,
        telegramTopicSyncMode: getTopicSyncMode(raw.telegramTopicSyncMode),
        adminIds: raw.adminIds,
      },
    };
  }

  let result: CreateBatchResult;

  try {
    result = await updateBatch(currentUser.profile.id, parsed.data);
  } catch (e) {
    if (e instanceof BatchError) {
      return {
        ok: false,
        errors: {
          formErrors: [e.message],
          fieldErrors: {},
        },
      };
    }

    return {
      ok: false,
      errors: {
        formErrors: [e instanceof Error ? e.message : 'Something went wrong'],
        fieldErrors: {},
      },
    };
  }

  revalidatePath('/admin/platform/batches');
  revalidatePath('/admin');
  revalidatePath('/');
  revalidatePath('/batches');

  return {
    ok: true,
    data: result,
  };
}

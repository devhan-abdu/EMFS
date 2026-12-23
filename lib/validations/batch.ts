import { z } from 'zod';
import { TELEGRAM_TOPIC_SYNC_MODES } from '@/db/schema/telegram-topic-sync-mode';
import {
  attendanceDaySchema,
  attendanceTimeSchema,
  DEFAULT_ATTENDANCE_DAY,
  DEFAULT_ATTENDANCE_TIME,
  DEFAULT_READING_DAYS,
  readingDaysSchema,
  scheduleFieldsRefinement,
} from '@/lib/validations/batch-settings';

export const createBatchSchema = z
  .object({
    id: z.string().uuid('Invalid batch ID').optional(),
    name: z.string().trim().min(1, 'Batch name is required'),

    maxMembers: z
      .number({ message: 'Max members must be a number' })
      .int('Max members must be an integer')
      .positive('Max members must be a positive integer'),

    paceGroupCount: z
      .number({ message: 'Pace group count must be a number' })
      .int('Pace group count must be an integer')
      .min(0, 'Pace group count cannot be negative')
      .default(0),

    startDate: z.coerce.date({
      message: 'Invalid start date',
    }),

    readingDays: readingDaysSchema.default([...DEFAULT_READING_DAYS]),

    attendanceDay: attendanceDaySchema.default(DEFAULT_ATTENDANCE_DAY),

    attendanceTime: attendanceTimeSchema.default(DEFAULT_ATTENDANCE_TIME),

    telegramTopicSyncMode: z.enum(TELEGRAM_TOPIC_SYNC_MODES, {
      message: 'Select a Telegram connection option',
    }),

    adminIds: z
      .array(z.string().uuid('Invalid admin UUID'))
      .min(1, 'At least 1 batch admin is required')
      .optional(),
  })
  .superRefine(scheduleFieldsRefinement)
  .refine(
    (data) => {
      if (data.id) return true;

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return data.startDate >= today;
    },
    {
      message: "Start date can't be in the past",
      path: ['startDate'],
    },
  );
export type Admins = {
  profileId: string;
  name: string;
};

export type BatchDetail = {
  id: string;
  name: string;
  maxMembers: number;
  paceGroupCount: number;
  autoApprove: boolean;
  registrationOpen: boolean;
  startDate: string | null;
  readingDays: number[];
  attendanceDay: number;
  attendanceTime: string;
  telegramTopicSyncMode: (typeof TELEGRAM_TOPIC_SYNC_MODES)[number];
  enrolled: number;
  admins: Admins[];
};

export type CreateBatchInput = z.infer<typeof createBatchSchema>;
export type CreateBatchRawInput = z.input<typeof createBatchSchema>;

export const toggleRegistrationSchema = z.object({
  batchId: z.string().trim().min(1, 'Batch ID is required'),
  open: z.boolean({ message: 'Registration status must be a boolean' }),
});
export type ToggleRegistrationInput = z.infer<typeof toggleRegistrationSchema>;

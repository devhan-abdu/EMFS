import { z } from 'zod';

export const WEEKDAY_OPTIONS = [
  { value: 0, shortLabel: 'Sun', label: 'Sunday' },
  { value: 1, shortLabel: 'Mon', label: 'Monday' },
  { value: 2, shortLabel: 'Tue', label: 'Tuesday' },
  { value: 3, shortLabel: 'Wed', label: 'Wednesday' },
  { value: 4, shortLabel: 'Thu', label: 'Thursday' },
  { value: 5, shortLabel: 'Fri', label: 'Friday' },
  { value: 6, shortLabel: 'Sat', label: 'Saturday' },
] as const;

export const DEFAULT_READING_DAYS: number[] = [1, 2, 3, 4, 5];
export const DEFAULT_ATTENDANCE_DAY = 6;
export const DEFAULT_ATTENDANCE_TIME = '20:00';
export const DEFAULT_ATTENDANCE_CLOSE_TIME = '23:59';

const HH_MM_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function getWeekdayShortLabel(day: number): string {
  return WEEKDAY_OPTIONS.find((opt) => opt.value === day)?.shortLabel ?? '';
}

export function getWeekdayLabel(day: number): string {
  return WEEKDAY_OPTIONS.find((opt) => opt.value === day)?.label ?? '';
}

export function formatWeekdayList(days: number[]): string {
  return [...new Set(days)]
    .sort((a, b) => a - b)
    .map(getWeekdayShortLabel)
    .filter(Boolean)
    .join(', ');
}

export const weekdayIndexSchema = z
  .number({ message: 'Day must be a number between 0 (Sun) and 6 (Sat)' })
  .int('Day must be an integer between 0 and 6')
  .min(0, 'Day must be between 0 (Sun) and 6 (Sat)')
  .max(6, 'Day must be between 0 (Sun) and 6 (Sat)');

export const readingDaysSchema = z
  .array(weekdayIndexSchema)
  .min(1, 'Select at least one reading day')
  .transform((days) => Array.from(new Set(days)).sort((a, b) => a - b));

export const attendanceDaySchema = weekdayIndexSchema;

export const attendanceTimeSchema = z
  .string()
  .trim()
  .regex(HH_MM_TIME_REGEX, 'Attendance time must be in HH:MM format');

export const attendanceCloseTimeSchema = z
  .string()
  .trim()
  .regex(HH_MM_TIME_REGEX, 'Attendance close time must be in HH:MM format');

export const scheduleFieldsRefinement = (
  data: { readingDays: number[]; attendanceDay: number },
  ctx: z.RefinementCtx,
) => {
  if (data.readingDays.includes(data.attendanceDay)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Attendance day cannot be one of the reading days',
      path: ['attendanceDay'],
    });
  }
};

export const updateScheduleSettingsSchema = z
  .object({
    batchId: z.string().uuid('Invalid batch ID'),
    paceGroupId: z
      .string()
      .uuid('Invalid pace group ID')
      .optional()
      .nullable()
      .transform((val) => (val === '' || val === 'all' ? null : val)),
    readingDays: readingDaysSchema,
    attendanceDay: attendanceDaySchema,
    attendanceTime: attendanceTimeSchema.default(DEFAULT_ATTENDANCE_TIME),
    attendanceCloseTime: attendanceCloseTimeSchema.default(
      DEFAULT_ATTENDANCE_CLOSE_TIME,
    ),
  })
  .superRefine(scheduleFieldsRefinement);

export type UpdateScheduleSettingsInput = z.infer<
  typeof updateScheduleSettingsSchema
>;

export const createBatchBreakSchema = z
  .object({
    batchId: z.string().uuid('Invalid batch ID'),
    paceGroupId: z
      .string()
      .uuid('Invalid pace group ID')
      .optional()
      .nullable()
      .transform((val) => (val === '' || val === 'all' ? null : val)),
    title: z
      .string()
      .trim()
      .min(1, 'Break title is required')
      .max(120, 'Break title must be 120 characters or fewer'),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format'),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format'),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export type CreateBatchBreakInput = z.infer<typeof createBatchBreakSchema>;

export const deleteBatchBreakSchema = z.object({
  breakId: z.string().uuid('Invalid break ID'),
  batchId: z.string().uuid('Invalid batch ID'),
});

export type DeleteBatchBreakInput = z.infer<typeof deleteBatchBreakSchema>;

import { z } from 'zod';

const baseTaskFields = {
  batchId: z.string().uuid(),
  paceGroupId: z.string().uuid(),
  batchDayNumber: z.coerce.number().int().nonnegative(),
  scheduledDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'scheduledDate must be YYYY-MM-DD'),
};

export const pioneerTaskSchema = z.object({
  ...baseTaskFields,
  stepNumber: z.coerce.number().int().positive(),
  content: z.string().trim().min(1, 'Task content is required'),
  startPage: z.coerce.number().int().positive(),
  endPage: z.coerce.number().int().positive(),
  imageUrl: z.string().trim().url().optional().or(z.literal('')),
});

export const followerTaskSchema = z.object({
  ...baseTaskFields,
  curriculumStepId: z.string().uuid(),
  contentOverride: z.string().trim().optional().or(z.literal('')),
});

export const curriculumStepSchema = z.object({
  batchId: z.string().uuid(),
  paceGroupId: z.string().uuid(),
  curriculumStepId: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(''))
    .transform((value) => value || undefined),
  stepNumber: z.coerce.number().int().positive(),
  startPage: z.coerce.number().int().positive(),
  endPage: z.coerce.number().int().positive(),
  content: z.string().trim().min(1, 'Task content is required.'),
});

export const curriculumTaskSchema = z.object({
  batchId: z.string().uuid(),
  paceGroupId: z.string().uuid(),
  taskId: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(''))
    .transform((value) => value || undefined),
  curriculumStepId: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(''))
    .transform((value) => value || undefined),
  stepNumber: z.coerce.number().int().positive().optional(),
  startPage: z.coerce.number().int().positive().optional(),
  endPage: z.coerce.number().int().positive().optional(),
  content: z.string().trim().optional(),
  batchDayNumber: z.coerce.number().int().positive().optional(),
  scheduledDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD for the task date.'),
  localCaptionOverride: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || null),
  clearLocalImageOverride: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
  intent: z.enum(['draft', 'schedule']).optional(),
});

export const manageTaskSchema = z.object({
  batchId: z.string().uuid(),
  paceGroupId: z.string().uuid(),
  taskId: z.string().uuid(),
  intent: z.enum(['cancel', 'retry']),
});

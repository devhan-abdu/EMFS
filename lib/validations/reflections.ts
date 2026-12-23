import { z } from 'zod';

import { sanitizeTelegramHtml } from '@/lib/curriculum/sanitize-telegram-html';

export const REFLECTION_VISIBILITIES = ['private', 'public'] as const;

export type ReflectionVisibility = (typeof REFLECTION_VISIBILITIES)[number];

export const REFLECTION_LIMITS = {
  TITLE_MAX_LENGTH: 150,
  CONTENT_MAX_LENGTH: 5000,
  CONTENT_TEXT_MAX_LENGTH: 4096,
  DEFAULT_HISTORY_LIMIT: 20,
  MAX_HISTORY_LIMIT: 50,
} as const;

function extractVisibleText(sanitizedHtml: string): string {
  return sanitizedHtml.replace(/<[^>]*>/g, '').trim();
}

export const createReflectionSchema = z.object({
  bookId: z.string().uuid('Please select a valid book'),
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(
      REFLECTION_LIMITS.TITLE_MAX_LENGTH,
      `Title must be at most ${REFLECTION_LIMITS.TITLE_MAX_LENGTH} characters`,
    ),
  content: z
    .string()
    .transform((value) => sanitizeTelegramHtml(value).trim())
    .refine((value) => extractVisibleText(value).length > 0, {
      message: 'Reflection text is required',
    })
    .refine((value) => value.length <= REFLECTION_LIMITS.CONTENT_MAX_LENGTH, {
      message: `Reflection text must be at most ${REFLECTION_LIMITS.CONTENT_MAX_LENGTH} characters`,
    }),
  visibility: z.enum(REFLECTION_VISIBILITIES).default('private'),
});

export type CreateReflectionInput = z.infer<typeof createReflectionSchema>;

const optionalBookFilterSchema = z.preprocess((value) => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed === '' || trimmed === 'all') return undefined;
  return trimmed;
}, z.string().uuid('Invalid book filter').optional());

export const reflectionHistoryQuerySchema = z.object({
  visibility: z.enum(['all', ...REFLECTION_VISIBILITIES]).default('all'),
  bookId: optionalBookFilterSchema,
  page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'Limit must be at least 1')
    .max(
      REFLECTION_LIMITS.MAX_HISTORY_LIMIT,
      `Limit cannot exceed ${REFLECTION_LIMITS.MAX_HISTORY_LIMIT}`,
    )
    .default(REFLECTION_LIMITS.DEFAULT_HISTORY_LIMIT),
});

export type ReflectionHistoryQuery = z.infer<
  typeof reflectionHistoryQuerySchema
>;

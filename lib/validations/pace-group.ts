import { z } from 'zod';

const minPagesSchema = z.coerce
  .number()
  .int('Minimum pages must be a whole number')
  .min(1, 'Minimum pages must be at least 1');
const maxPagesSchema = z.coerce
  .number()
  .int('Maximum pages must be a whole number')
  .min(1, 'Maximum pages must be at least 1');

export function normalizePaceGroupInput(input: unknown): unknown {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return input;
  }

  const fields = input as Record<string, unknown>;
  const { min_pages, max_pages, ...rest } = fields;

  return {
    ...rest,
    minPages: fields.minPages ?? min_pages,
    maxPages: fields.maxPages ?? max_pages,
  };
}

export const createPaceGroupBaseSchema = z.object({
  batchId: z.string().uuid('Invalid batch ID'),
  name: z.string().trim().min(1, 'Group name is required').max(100),
  minPages: minPagesSchema,
  maxPages: maxPagesSchema,
  /** Deliberate override of the batch's planned pace-group count. */
  overridePlannedCount: z.boolean().optional().default(false),
});

export const createPaceGroupSchema = createPaceGroupBaseSchema.refine(
  (value) => value.minPages <= value.maxPages,
  {
    message: 'Minimum pages cannot exceed maximum pages',
    path: ['minPages'],
  },
);
export type CreatePaceGroupInput = z.infer<typeof createPaceGroupSchema>;

export const updatePaceGroupSchema = z
  .object({
    paceGroupId: z.string().uuid('Invalid pace group ID'),
    name: z
      .string()
      .trim()
      .min(1, 'Group name is required')
      .max(100)
      .optional(),
    minPages: minPagesSchema.optional(),
    maxPages: maxPagesSchema.optional(),
  })
  .refine(
    (value) =>
      value.minPages === undefined ||
      value.maxPages === undefined ||
      value.minPages <= value.maxPages,
    {
      message: 'Minimum pages cannot exceed maximum pages',
      path: ['minPages'],
    },
  );
export type UpdatePaceGroupInput = z.infer<typeof updatePaceGroupSchema>;

export const archivePaceGroupSchema = z.object({
  paceGroupId: z.string().uuid('Invalid pace group ID'),
});
export type ArchivePaceGroupInput = z.infer<typeof archivePaceGroupSchema>;

export const listPaceGroupsSchema = z.object({
  batchId: z.string().uuid('Invalid batch ID'),
  includeArchived: z.boolean().optional().default(false),
});
export type ListPaceGroupsInput = z.infer<typeof listPaceGroupsSchema>;

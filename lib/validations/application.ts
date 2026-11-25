import { z } from 'zod';
import { PACE_GROUP_PREFERENCES } from '@/db/schema/applications';

export const paceGroupPreferenceSchema = z
  .enum(PACE_GROUP_PREFERENCES)
  .optional();

const ethiopianPhoneRegex = /^(?:\+251|0)[79]\d{8}$/;

export const createApplicationSchema = z
  .object({
    batchId: z.string().uuid(),
    firstName: z.string().trim().min(1, 'First name is required'),
    fatherName: z.string().trim().min(1, 'Father name is required'),
    grandfatherName: z.string().trim().optional(),
    phoneNumber: z
      .string()
      .trim()
      .min(1, 'Phone number is required')
      .regex(
        ethiopianPhoneRegex,
        'Please provide a valid Ethiopian phone number (e.g., +251911234567 or 0911234567)',
      ),
    preferredPaceGroupId: z.string().uuid().optional(),
    requestedPagesPerDay: z.coerce.number().int().min(1).max(100).optional(),
  })
  .refine((d) => !(d.preferredPaceGroupId && d.requestedPagesPerDay), {
    message: 'Choose a group or enter pages per day, not both.',
    path: ['requestedPagesPerDay'],
  });

export type FormState = {
  values?: Partial<z.infer<typeof createApplicationSchema>>;
  errors?: Partial<
    Record<keyof z.infer<typeof createApplicationSchema>, string[]>
  > | null;
  formError?: string | null;
  success: boolean;
};

export const reviewApplicationSchema = z.object({
  applicationId: z.string().uuid(),
  decision: z.enum(['approved', 'rejected']),
});

export type ReviewApplicationInput = z.infer<typeof reviewApplicationSchema>;
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;

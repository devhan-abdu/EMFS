import { z } from 'zod';

export const updateSuperAdminAccessSchema = z.object({
  profileId: z.string().min(1, 'Invalid super-admin access update.'),
  isSuperAdmin: z.enum(['true', 'false'], {
    message: 'Invalid super-admin access update.',
  }),
});

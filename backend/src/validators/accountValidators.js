import { z } from 'zod';
import { passwordSchema } from './common.js';

export const profileBody = z
  .object({ displayName: z.string().trim().min(1, 'Enter your name.').max(80, 'Use 80 characters or fewer.') })
  .strict();

export const signatureBody = z
  .object({ signature: z.string().max(500, 'Use 500 characters or fewer.') })
  .strict();

export const passwordBody = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(128),
    newPassword: passwordSchema,
  })
  .strict();

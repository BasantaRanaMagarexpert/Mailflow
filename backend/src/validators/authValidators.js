import { z } from 'zod';
import { env } from '../config/env.js';
import { isAddressInDomain } from '../utils/emailIdentity.js';

export const mailflowEmail = z
  .string({ required_error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .refine((value) => isAddressInDomain(value, env.MAIL_DOMAIN), {
    message: `Use your @${env.MAIL_DOMAIN} address. Other email providers cannot sign in here.`,
  });

export const loginBody = z.object({
  email: mailflowEmail,
  password: z.string({ required_error: 'Password is required.' }).min(1, 'Password is required.').max(128),
  rememberMe: z.boolean().optional().default(false),
});

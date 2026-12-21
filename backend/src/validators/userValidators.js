import { z } from 'zod';
import { ROLES } from '../config/permissions.js';
import {
  USERNAME_MAX,
  USERNAME_MIN,
  isReservedUsername,
  isValidUsername,
} from '../utils/emailIdentity.js';
import { passwordSchema } from './common.js';

const usernameSchema = z
  .string({ required_error: 'Username is required.' })
  .trim()
  .toLowerCase()
  .min(USERNAME_MIN, `Username must be at least ${USERNAME_MIN} characters.`)
  .max(USERNAME_MAX, `Username must be ${USERNAME_MAX} characters or fewer.`)
  .refine(isValidUsername, 'Use letters, numbers, dots, hyphens or underscores. Start and end with a letter or number.')
  .refine((value) => !isReservedUsername(value), 'This username is reserved.');

// SUPER_ADMIN is deliberately absent: it can never be assigned through the API.
export const createUserBody = z
  .object({
    displayName: z
      .string({ required_error: 'Name is required.' })
      .trim()
      .min(1, 'Name is required.')
      .max(80, 'Name must be 80 characters or fewer.'),
    username: usernameSchema,
    role: z.enum([ROLES.ADMIN, ROLES.SUPPORT, ROLES.USER], { errorMap: () => ({ message: 'Choose a valid role.' }) }),
    password: passwordSchema,
  })
  .strict();

export const listUsersQuery = z.object({
  search: z.string().trim().max(100).optional(),
  role: z.enum(Object.values(ROLES)).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'PENDING_DELETION']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

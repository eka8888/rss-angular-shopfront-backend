import { z } from 'zod';
import {
  dateOfBirthSchema,
  emailSchema,
  passwordSchema,
} from '../../shared/validation/common.schema.js';

export const updateUserBodySchema = z
  .object({
    firstName: z.string().trim().min(1, 'firstName is required'),
    lastName: z.string().trim().min(1, 'lastName is required'),
    email: emailSchema,
    dateOfBirth: dateOfBirthSchema,
  })
  .openapi({
    description: 'Updates the authenticated customer’s profile fields.',
    example: {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      dateOfBirth: '1990-05-14',
    },
  });

export type UpdateUserBody = z.infer<typeof updateUserBodySchema>;

export const changePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1, 'currentPassword is required'),
    newPassword: passwordSchema,
  })
  .openapi({
    description: 'Changes the authenticated customer’s password.',
    example: {
      currentPassword: 'OldPassword123',
      newPassword: 'NewPassword456',
    },
  });

export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;

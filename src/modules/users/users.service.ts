import { Prisma } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { hashPassword, verifyPassword } from '../../shared/password.js';
import { toUserResponse } from '../../shared/dto/user.mapper.js';
import type { UserResponse } from '../../shared/dto/user.dto.js';
import * as usersRepository from './users.repository.js';
import type { UserWithAddresses } from './users.repository.js';
import type { ChangePasswordBody, UpdateUserBody } from './users.schema.js';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function getUserOrThrow(userId: string): Promise<UserWithAddresses> {
  const user = await usersRepository.findByIdWithAddresses(userId);
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'User no longer exists');
  }
  return user;
}

export async function getProfile(userId: string): Promise<UserResponse> {
  const user = await getUserOrThrow(userId);
  return toUserResponse(user, user.addresses);
}

export async function updateProfile(userId: string, input: UpdateUserBody): Promise<UserResponse> {
  await getUserOrThrow(userId);
  const email = normalizeEmail(input.email);

  try {
    const user = await usersRepository.updateById(userId, {
      firstName: input.firstName,
      lastName: input.lastName,
      email,
      dateOfBirth: new Date(input.dateOfBirth),
    });
    return toUserResponse(user, user.addresses);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'Email is already registered');
    }
    throw error;
  }
}

export async function changePassword(
  userId: string,
  input: ChangePasswordBody,
): Promise<UserResponse> {
  const user = await getUserOrThrow(userId);

  const currentPasswordMatches = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!currentPasswordMatches) {
    throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
  }

  const newPasswordHash = await hashPassword(input.newPassword);
  await usersRepository.updatePasswordHash(userId, newPasswordHash);

  return toUserResponse(user, user.addresses);
}

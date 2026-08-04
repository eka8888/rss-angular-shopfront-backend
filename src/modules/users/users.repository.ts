import type { Address, User } from '@prisma/client';
import { prisma } from '../../config/db.js';

export interface UserWithAddresses extends User {
  addresses: Address[];
}

export interface UpdateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  dateOfBirth: Date;
}

export function findByIdWithAddresses(id: string): Promise<UserWithAddresses | null> {
  return prisma.user.findUnique({ where: { id }, include: { addresses: true } });
}

export function updateById(id: string, data: UpdateUserInput): Promise<UserWithAddresses> {
  return prisma.user.update({ where: { id }, data, include: { addresses: true } });
}

export function updatePasswordHash(id: string, passwordHash: string): Promise<User> {
  return prisma.user.update({ where: { id }, data: { passwordHash } });
}

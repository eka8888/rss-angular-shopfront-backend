import type { Address } from '@prisma/client';
import { prisma } from '../../config/db.js';

export interface AddressInput {
  streetName: string;
  city: string;
  postalCode: string;
  countryCode: string;
}

export function findByIdAndUserId(addressId: string, userId: string): Promise<Address | null> {
  return prisma.address.findFirst({ where: { id: addressId, userId } });
}

export function findManyByUserId(userId: string): Promise<Address[]> {
  return prisma.address.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
}

export function create(userId: string, input: AddressInput): Promise<Address> {
  return prisma.address.create({
    data: { ...input, userId },
  });
}

export function update(addressId: string, input: AddressInput): Promise<Address> {
  return prisma.address.update({
    where: { id: addressId },
    data: input,
  });
}

export function remove(addressId: string): Promise<Address> {
  return prisma.address.delete({ where: { id: addressId } });
}

export async function setDefaultShipping(userId: string, addressId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.address.updateMany({
      where: { userId, isDefaultShipping: true },
      data: { isDefaultShipping: false },
    });
    await tx.address.update({
      where: { id: addressId },
      data: { isDefaultShipping: true },
    });
  });
}

export async function setDefaultBilling(userId: string, addressId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.address.updateMany({
      where: { userId, isDefaultBilling: true },
      data: { isDefaultBilling: false },
    });
    await tx.address.update({
      where: { id: addressId },
      data: { isDefaultBilling: true },
    });
  });
}

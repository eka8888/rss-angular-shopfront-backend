import type { Address, User } from '@prisma/client';
import { prisma } from '../../config/db.js';

export interface AddressCreateInput {
  streetName: string;
  city: string;
  postalCode: string;
  countryCode: string;
  isDefaultShipping: boolean;
  isDefaultBilling: boolean;
}

export interface UserCreateInput {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  dateOfBirth: Date;
}

export function findUserByEmail(email: string): Promise<User | null> {
  //ეს ფუნქცია ეძებს მომხმარებელს email-ით.
  return prisma.user.findUnique({ where: { email } });
}

export async function createUserWithAddresses(
  user: UserCreateInput,
  addresses: AddressCreateInput[],
): Promise<{ user: User; addresses: Address[] }> {
  return prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({ data: user });

    const createdAddresses = await Promise.all(
      addresses.map((address) =>
        tx.address.create({
          data: { ...address, userId: createdUser.id },
        }),
      ),
    );

    return { user: createdUser, addresses: createdAddresses };
  });
}

import { Prisma } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { toAddressSummaryResponse } from '../../shared/dto/user.mapper.js';
import type { AddressSummaryResponse } from '../../shared/dto/user.dto.js';
import * as addressRepository from './users.address.repository.js';
import type { AddressInput } from './users.address.repository.js';
import type { AddressRequestBody } from './users.address.schema.js';

function toAddressInput(body: AddressRequestBody): AddressInput {
  return {
    streetName: body.streetName,
    city: body.city,
    postalCode: body.postalCode,
    countryCode: body.country,
  };
}

function addressNotFound(): AppError {
  return new AppError(404, 'NOT_FOUND', 'Address not found');
}

async function assertOwnedAddress(userId: string, addressId: string): Promise<void> {
  const address = await addressRepository.findByIdAndUserId(addressId, userId);
  if (!address) {
    throw addressNotFound();
  }
}

// Between the ownership check above and the mutation below, a concurrent request
// against the same address (e.g. two tabs deleting the same address) can make Prisma
// throw P2025 (record to update/delete not found). Translating that into the same
// 404 the ownership check already throws keeps the failure mode consistent regardless
// of which step loses the race.
async function rejectIfAddressMissing<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw addressNotFound();
    }
    throw error;
  }
}

async function summarize(userId: string): Promise<AddressSummaryResponse> {
  const addresses = await addressRepository.findManyByUserId(userId);
  return toAddressSummaryResponse(addresses);
}

export async function addAddress(
  userId: string,
  input: AddressRequestBody,
): Promise<AddressSummaryResponse> {
  await addressRepository.create(userId, toAddressInput(input));
  return summarize(userId);
}

export async function updateAddress(
  userId: string,
  addressId: string,
  input: AddressRequestBody,
): Promise<AddressSummaryResponse> {
  await assertOwnedAddress(userId, addressId);
  await rejectIfAddressMissing(() => addressRepository.update(addressId, toAddressInput(input)));
  return summarize(userId);
}

export async function deleteAddress(
  userId: string,
  addressId: string,
): Promise<AddressSummaryResponse> {
  await assertOwnedAddress(userId, addressId);
  await rejectIfAddressMissing(() => addressRepository.remove(addressId));
  return summarize(userId);
}

export async function setDefaultShipping(
  userId: string,
  addressId: string,
): Promise<AddressSummaryResponse> {
  await assertOwnedAddress(userId, addressId);
  await rejectIfAddressMissing(() => addressRepository.setDefaultShipping(userId, addressId));
  return summarize(userId);
}

export async function setDefaultBilling(
  userId: string,
  addressId: string,
): Promise<AddressSummaryResponse> {
  await assertOwnedAddress(userId, addressId);
  await rejectIfAddressMissing(() => addressRepository.setDefaultBilling(userId, addressId));
  return summarize(userId);
}

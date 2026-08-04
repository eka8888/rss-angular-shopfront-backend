import type { Address, User } from '@prisma/client';
import type { AddressResponse, AddressSummaryResponse, UserResponse } from './user.dto.js';

export function toAddressResponse(address: Address): AddressResponse {
  return {
    id: address.id,
    streetName: address.streetName,
    city: address.city,
    country: address.countryCode,
    postalCode: address.postalCode,
  };
}

export function toAddressSummaryResponse(addresses: Address[]): AddressSummaryResponse {
  return {
    addresses: addresses.map(toAddressResponse),
    defaultShippingAddressId: addresses.find((a) => a.isDefaultShipping)?.id ?? null,
    defaultBillingAddressId: addresses.find((a) => a.isDefaultBilling)?.id ?? null,
  };
}

export function toUserResponse(user: User, addresses: Address[]): UserResponse {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    dateOfBirth: user.dateOfBirth ? user.dateOfBirth.toISOString().slice(0, 10) : null,
    ...toAddressSummaryResponse(addresses),
  };
}

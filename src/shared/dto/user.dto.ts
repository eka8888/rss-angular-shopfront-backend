export interface AddressResponse {
  id: string;
  streetName: string;
  city: string;
  country: string;
  postalCode: string;
}

export interface AddressSummaryResponse {
  addresses: AddressResponse[];
  defaultShippingAddressId: string | null;
  defaultBillingAddressId: string | null;
}

export interface UserResponse extends AddressSummaryResponse {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
}

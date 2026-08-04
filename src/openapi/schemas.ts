import { z } from 'zod';
import { loginBodySchema, registerBodySchema } from '../modules/auth/auth.schema.js';
import { changePasswordBodySchema, updateUserBodySchema } from '../modules/users/users.schema.js';
import { addressRequestBodySchema } from '../modules/users/users.address.schema.js';
import { registry } from './registry.js';

const errorDetailSchema = z.object({
  field: z.string().openapi({ example: 'email' }),
  message: z.string().openapi({ example: 'Invalid email address' }),
});

export const errorResponseSchema = registry.register(
  'ErrorResponse',
  z
    .object({
      error: z.object({
        code: z.string().openapi({ example: 'VALIDATION_ERROR' }),
        message: z.string().openapi({ example: 'Validation failed' }),
        details: z.array(errorDetailSchema),
      }),
    })
    .openapi({ description: 'Standard error response shape, used for every 4xx/5xx.' }),
);

export const registerRequestSchema = registry.register('RegisterRequest', registerBodySchema);
export const loginRequestSchema = registry.register('LoginRequest', loginBodySchema);
export const updateUserRequestSchema = registry.register('UpdateUserRequest', updateUserBodySchema);
export const changePasswordRequestSchema = registry.register(
  'ChangePasswordRequest',
  changePasswordBodySchema,
);

export const addressResponseSchema = registry.register(
  'AddressResponse',
  z.object({
    id: z.string().uuid().openapi({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' }),
    streetName: z.string().openapi({ example: 'Rustaveli Ave 1' }),
    city: z.string().openapi({ example: 'Tbilisi' }),
    country: z.string().openapi({ example: 'GE' }),
    postalCode: z.string().openapi({ example: '0108' }),
  }),
);

export const addressRequestSchema = registry.register('AddressRequest', addressRequestBodySchema);

export const addressSummaryResponseSchema = registry.register(
  'AddressSummaryResponse',
  z.object({
    addresses: z.array(addressResponseSchema),
    defaultShippingAddressId: z.string().uuid().nullable(),
    defaultBillingAddressId: z.string().uuid().nullable(),
  }),
);

export const userResponseSchema = registry.register(
  'UserResponse',
  z.object({
    id: z.string().uuid().openapi({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' }),
    email: z.string().email().openapi({ example: 'ada@example.com' }),
    firstName: z.string().nullable().openapi({ example: 'Ada' }),
    lastName: z.string().nullable().openapi({ example: 'Lovelace' }),
    dateOfBirth: z.string().nullable().openapi({ example: '1990-05-14' }),
    addresses: z.array(addressResponseSchema),
    defaultShippingAddressId: z.string().uuid().nullable(),
    defaultBillingAddressId: z.string().uuid().nullable(),
  }),
);

export const authResponseSchema = registry.register(
  'AuthResponse',
  z.object({
    accessToken: z.string().openapi({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' }),
    user: z.object({
      id: z.string().uuid().openapi({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' }),
      email: z.string().email().openapi({ example: 'ada@example.com' }),
      firstName: z.string().nullable().openapi({ example: 'Ada' }),
      lastName: z.string().nullable().openapi({ example: 'Lovelace' }),
    }),
  }),
);

export const healthResponseSchema = registry.register(
  'HealthResponse',
  z.object({ status: z.literal('ok') }),
);

export const categoryResponseSchema = registry.register(
  'CategoryResponse',
  z.object({
    id: z.string().uuid().openapi({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' }),
    key: z.string().nullable().openapi({ example: 'tableware' }),
    name: z.string().openapi({ example: 'Tableware' }),
    imageUrl: z.string().nullable().openapi({ example: null }),
  }),
);

export const productResponseSchema = registry.register(
  'ProductResponse',
  z.object({
    id: z.string().openapi({ example: 'ceramic-mug' }),
    name: z.string().openapi({ example: 'Ceramic Mug' }),
    price: z.number().openapi({ example: 24.99 }),
    description: z.string().nullable().openapi({ example: 'A handmade ceramic mug.' }),
    categoryId: z.string().uuid().nullable().openapi({
      example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    }),
    image: z.string().nullable().openapi({ example: 'https://example.com/mug.jpg' }),
    detailedImage: z.string().nullable().openapi({ example: 'https://example.com/mug-detail.jpg' }),
    createdAt: z.string().openapi({ example: '2026-07-27T10:00:00.000Z' }),
    lastModifiedAt: z.string().openapi({ example: '2026-07-27T10:00:00.000Z' }),
  }),
);

export const productListResponseSchema = registry.register(
  'ProductListResponse',
  z.object({
    items: z.array(productResponseSchema),
    meta: z.object({
      total: z.number().openapi({ example: 1 }),
      limit: z.number().openapi({ example: 50 }),
      offset: z.number().openapi({ example: 0 }),
    }),
  }),
);

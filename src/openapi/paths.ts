import type { ResponseConfig } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { registry } from './registry.js';
import {
  addressRequestSchema,
  addressSummaryResponseSchema,
  authResponseSchema,
  categoryResponseSchema,
  changePasswordRequestSchema,
  errorResponseSchema,
  healthResponseSchema,
  loginRequestSchema,
  productListResponseSchema,
  productResponseSchema,
  registerRequestSchema,
  updateUserRequestSchema,
  userResponseSchema,
} from './schemas.js';
import { productListQuerySchema } from '../modules/products/products.schema.js';
import { addressIdParamsSchema } from '../modules/users/users.address.schema.js';

function errorResponse(description: string): ResponseConfig {
  return {
    description,
    content: { 'application/json': { schema: errorResponseSchema } },
  };
}

registry.registerPath({
  method: 'get',
  path: '/health',
  summary: 'Liveness check',
  description:
    'Ops-only smoke-test route. Outside the /api/v1 surface defined in docs/API_CONTRACT.md.',
  tags: ['Health'],
  responses: {
    200: {
      description: 'Service is up.',
      content: { 'application/json': { schema: healthResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/register',
  summary: 'Register a new customer account',
  tags: ['Auth'],
  request: {
    body: {
      content: { 'application/json': { schema: registerRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Account created.',
      content: { 'application/json': { schema: userResponseSchema } },
    },
    400: errorResponse('Validation error.'),
    409: errorResponse('Email is already registered.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/login',
  summary: 'Authenticate and receive a JWT access token',
  tags: ['Auth'],
  request: {
    body: {
      content: { 'application/json': { schema: loginRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Authenticated successfully.',
      content: { 'application/json': { schema: authResponseSchema } },
    },
    400: errorResponse('Validation error.'),
    401: errorResponse('Invalid email or password.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/logout',
  summary: 'Log out the current session',
  description:
    'Stateless no-op: the JWT design has no server-side session store, so there is nothing to invalidate. The client is expected to discard the token.',
  tags: ['Auth'],
  security: [{ bearerAuth: [] }],
  responses: {
    204: {
      description: 'Logged out. No response body.',
    },
    401: errorResponse('Missing, malformed, or expired token.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/categories',
  summary: 'List all categories',
  tags: ['Categories'],
  responses: {
    200: {
      description: 'List of categories.',
      content: { 'application/json': { schema: z.array(categoryResponseSchema) } },
    },
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/products',
  summary: 'List and search the product catalog',
  tags: ['Products'],
  request: {
    query: productListQuerySchema,
  },
  responses: {
    200: {
      description: 'Paginated product list.',
      content: { 'application/json': { schema: productListResponseSchema } },
    },
    400: errorResponse('Invalid query parameters.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/products/{key}',
  summary: 'Fetch a single product by its stable key',
  tags: ['Products'],
  request: {
    params: z.object({
      key: z.string().openapi({ example: 'ceramic-mug' }),
    }),
  },
  responses: {
    200: {
      description: 'The product.',
      content: { 'application/json': { schema: productResponseSchema } },
    },
    404: errorResponse('No product exists with the given key.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/users/me',
  summary: "Fetch the authenticated customer's profile",
  tags: ['Users'],
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'The authenticated user.',
      content: { 'application/json': { schema: userResponseSchema } },
    },
    401: errorResponse('Missing, malformed, or expired token.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/users/me',
  summary: "Update the authenticated customer's profile",
  tags: ['Users'],
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { 'application/json': { schema: updateUserRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated user.',
      content: { 'application/json': { schema: userResponseSchema } },
    },
    400: errorResponse('Validation error.'),
    401: errorResponse('Missing, malformed, or expired token.'),
    409: errorResponse('Email is already registered.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/users/me/password',
  summary: "Change the authenticated customer's password",
  tags: ['Users'],
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { 'application/json': { schema: changePasswordRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Password changed; returns the current user.',
      content: { 'application/json': { schema: userResponseSchema } },
    },
    400: errorResponse(
      'Validation error, or the current password is incorrect (INVALID_CURRENT_PASSWORD).',
    ),
    401: errorResponse('Missing, malformed, or expired token.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/users/me/addresses',
  summary: 'Add a new address',
  tags: ['Users'],
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { 'application/json': { schema: addressRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Address created; returns the full address summary.',
      content: { 'application/json': { schema: addressSummaryResponseSchema } },
    },
    400: errorResponse('Validation error.'),
    401: errorResponse('Missing, malformed, or expired token.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/users/me/addresses/{addressId}',
  summary: 'Update an existing address',
  tags: ['Users'],
  security: [{ bearerAuth: [] }],
  request: {
    params: addressIdParamsSchema,
    body: {
      content: { 'application/json': { schema: addressRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Address updated; returns the full address summary.',
      content: { 'application/json': { schema: addressSummaryResponseSchema } },
    },
    400: errorResponse('Validation error.'),
    401: errorResponse('Missing, malformed, or expired token.'),
    404: errorResponse('Address does not exist or is not owned by the authenticated user.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'delete',
  path: '/api/v1/users/me/addresses/{addressId}',
  summary: 'Delete an address',
  tags: ['Users'],
  security: [{ bearerAuth: [] }],
  request: {
    params: addressIdParamsSchema,
  },
  responses: {
    200: {
      description:
        'Address deleted; returns the refreshed address summary. If the deleted address was a default, the corresponding default id becomes null.',
      content: { 'application/json': { schema: addressSummaryResponseSchema } },
    },
    401: errorResponse('Missing, malformed, or expired token.'),
    404: errorResponse('Address does not exist or is not owned by the authenticated user.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/users/me/addresses/{addressId}/default-shipping',
  summary: 'Mark an address as the default shipping address',
  tags: ['Users'],
  security: [{ bearerAuth: [] }],
  request: {
    params: addressIdParamsSchema,
  },
  responses: {
    200: {
      description: 'Default shipping address updated; returns the full address summary.',
      content: { 'application/json': { schema: addressSummaryResponseSchema } },
    },
    401: errorResponse('Missing, malformed, or expired token.'),
    404: errorResponse('Address does not exist or is not owned by the authenticated user.'),
    500: errorResponse('Unexpected server error.'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/users/me/addresses/{addressId}/default-billing',
  summary: 'Mark an address as the default billing address',
  tags: ['Users'],
  security: [{ bearerAuth: [] }],
  request: {
    params: addressIdParamsSchema,
  },
  responses: {
    200: {
      description: 'Default billing address updated; returns the full address summary.',
      content: { 'application/json': { schema: addressSummaryResponseSchema } },
    },
    401: errorResponse('Missing, malformed, or expired token.'),
    404: errorResponse('Address does not exist or is not owned by the authenticated user.'),
    500: errorResponse('Unexpected server error.'),
  },
});

import { z } from 'zod';
import { countrySchema, postalCodeMatchesCountry } from '../../shared/validation/common.schema.js';

export const addressRequestBodySchema = z
  .object({
    streetName: z.string().trim().min(1, 'streetName is required'),
    city: z.string().trim().min(1, 'city is required'),
    country: countrySchema,
    postalCode: z.string().trim().min(1, 'postalCode is required'),
  })
  .superRefine((data, ctx) => {
    if (!postalCodeMatchesCountry(data.country, data.postalCode)) {
      ctx.addIssue({
        code: 'custom',
        path: ['postalCode'],
        message: `postalCode format is invalid for country ${data.country}`,
      });
    }
  })
  .openapi({
    description: 'Creates or updates a customer address.',
    example: {
      streetName: 'Rustaveli Ave 1',
      city: 'Tbilisi',
      country: 'GE',
      postalCode: '0108',
    },
  });

export type AddressRequestBody = z.infer<typeof addressRequestBodySchema>;

// Shared with src/openapi/paths.ts so the documented parameter shape and the
// runtime validation can never drift apart the way they previously did.
export const addressIdParamsSchema = z.object({
  addressId: z
    .string()
    .uuid('addressId must be a valid UUID')
    .openapi({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' }),
});

export type AddressIdParams = z.infer<typeof addressIdParamsSchema>;

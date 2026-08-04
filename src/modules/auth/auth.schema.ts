import { z } from 'zod';
import {
  countrySchema,
  dateOfBirthSchema,
  emailSchema,
  passwordSchema,
  postalCodeMatchesCountry,
} from '../../shared/validation/common.schema.js';

export const registerBodySchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    firstName: z.string().trim().min(1, 'firstName is required'),
    lastName: z.string().trim().min(1, 'lastName is required'),
    dateOfBirth: dateOfBirthSchema,
    country: countrySchema,
    street: z.string().trim().min(1, 'street is required'),
    city: z.string().trim().min(1, 'city is required'),
    postalCode: z.string().trim().min(1, 'postalCode is required'),
    useSameAddressForBilling: z.boolean(),
    billingCountry: countrySchema.optional(),
    billingStreet: z.string().trim().min(1).optional(),
    billingCity: z.string().trim().min(1).optional(),
    billingPostalCode: z.string().trim().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    if (!postalCodeMatchesCountry(data.country, data.postalCode)) {
      ctx.addIssue({
        code: 'custom',
        path: ['postalCode'],
        message: `postalCode format is invalid for country ${data.country}`,
      });
    }

    if (data.useSameAddressForBilling) {
      return;
    }

    const requiredBillingFields = [
      ['billingCountry', data.billingCountry] as const,
      ['billingStreet', data.billingStreet] as const,
      ['billingCity', data.billingCity] as const,
      ['billingPostalCode', data.billingPostalCode] as const,
    ];

    for (const [field, value] of requiredBillingFields) {
      if (!value) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: `${field} is required when useSameAddressForBilling is false`,
        });
      }
    }

    if (data.billingCountry && data.billingPostalCode) {
      if (!postalCodeMatchesCountry(data.billingCountry, data.billingPostalCode)) {
        ctx.addIssue({
          code: 'custom',
          path: ['billingPostalCode'],
          message: `billingPostalCode format is invalid for country ${data.billingCountry}`,
        });
      }
    }
  })
  .openapi({
    description:
      'Creates a new customer account plus its shipping (and optionally billing) address.',
    example: {
      email: 'ada@example.com',
      password: 'Password123',
      firstName: 'Ada',
      lastName: 'Lovelace',
      dateOfBirth: '1990-05-14',
      country: 'GE',
      street: 'Rustaveli Ave 1',
      city: 'Tbilisi',
      postalCode: '0108',
      useSameAddressForBilling: true,
    },
  });

export type RegisterBody = z.infer<typeof registerBodySchema>;

export const loginBodySchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'password is required'),
  })
  .openapi({
    description: 'Authenticates a customer and issues a JWT access token.',
    example: {
      email: 'ada@example.com',
      password: 'Password123',
    },
  });

export type LoginBody = z.infer<typeof loginBodySchema>;

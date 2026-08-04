import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

extendZodWithOpenApi(z);

export const emailSchema = z.string().trim().toLowerCase().email('Invalid email address');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one number');

export const dateOfBirthSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date')
  .refine((value) => new Date(value).getTime() < Date.now(), 'dateOfBirth must be in the past');

export const SUPPORTED_COUNTRIES = ['GE', 'US', 'DE'] as const;
export type SupportedCountry = (typeof SUPPORTED_COUNTRIES)[number];

const POSTAL_CODE_PATTERNS: Record<SupportedCountry, RegExp> = {
  GE: /^\d{4}$/,
  US: /^\d{5}(-\d{4})?$/,
  DE: /^\d{5}$/,
};

export function postalCodeMatchesCountry(country: string, postalCode: string): boolean {
  const pattern = POSTAL_CODE_PATTERNS[country as SupportedCountry];
  return pattern ? pattern.test(postalCode) : false;
}

export const countrySchema = z.enum(SUPPORTED_COUNTRIES);

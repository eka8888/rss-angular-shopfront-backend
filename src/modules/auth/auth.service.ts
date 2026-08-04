import { Prisma } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { hashPassword, verifyPassword } from '../../shared/password.js';
import { signAccessToken } from '../../shared/jwt.js';
import { toUserResponse } from '../../shared/dto/user.mapper.js';
import type { UserResponse } from '../../shared/dto/user.dto.js';
import * as authRepository from './auth.repository.js';
import type { AddressCreateInput } from './auth.repository.js';
import type { LoginBody, RegisterBody } from './auth.schema.js';
import type { AuthResponse } from './auth.types.js';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function buildAddressPlan(input: RegisterBody): AddressCreateInput[] {
  if (input.useSameAddressForBilling) {
    return [
      {
        streetName: input.street,
        city: input.city,
        postalCode: input.postalCode,
        countryCode: input.country,
        isDefaultShipping: true,
        isDefaultBilling: true,
      },
    ];
  }

  return [
    {
      streetName: input.street,
      city: input.city,
      postalCode: input.postalCode,
      countryCode: input.country,
      isDefaultShipping: true,
      isDefaultBilling: false,
    },
    {
      streetName: input.billingStreet!,
      city: input.billingCity!,
      postalCode: input.billingPostalCode!,
      countryCode: input.billingCountry!,
      isDefaultShipping: false,
      isDefaultBilling: true,
    },
  ];
}

export async function register(input: RegisterBody): Promise<UserResponse> {
  const email = normalizeEmail(input.email);
  const passwordHash = await hashPassword(input.password);
  const addressPlan = buildAddressPlan(input);

  try {
    const { user, addresses } = await authRepository.createUserWithAddresses(
      {
        email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        dateOfBirth: new Date(input.dateOfBirth),
      },
      addressPlan,
    );

    return toUserResponse(user, addresses);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'Email is already registered');
    }
    throw error;
  }
}

export async function login(input: LoginBody): Promise<AuthResponse> {
  const email = normalizeEmail(input.email);
  const invalidCredentials = () =>
    new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

  const user = await authRepository.findUserByEmail(email);
  if (!user) {
    throw invalidCredentials();
  }

  const passwordMatches = await verifyPassword(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw invalidCredentials();
  }

  const accessToken = signAccessToken({ sub: user.id });

  return {
    accessToken,
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    },
  };
}

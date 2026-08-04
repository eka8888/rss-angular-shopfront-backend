import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdUserIds: string[] = [];

function uniqueEmail(): string {
  return `register-${randomUUID()}@example.com`;
}

function validRegisterBody(overrides: Record<string, unknown> = {}) {
  return {
    email: uniqueEmail(),
    password: 'Password123',
    firstName: 'Ada',
    lastName: 'Lovelace',
    dateOfBirth: '1990-05-14',
    country: 'GE',
    street: 'Rustaveli Ave 1',
    city: 'Tbilisi',
    postalCode: '0108',
    useSameAddressForBilling: true,
    ...overrides,
  };
}

afterEach(async () => {
  if (createdUserIds.length === 0) {
    return;
  }
  await prisma.address.deleteMany({ where: { userId: { in: createdUserIds } } });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  createdUserIds.length = 0;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /api/v1/auth/register', () => {
  it('registers a user with one address marked as both defaults when useSameAddressForBilling is true', async () => {
    const body = validRegisterBody();

    const response = await request(app).post('/api/v1/auth/register').send(body);

    expect(response.status).toBe(201);
    createdUserIds.push(response.body.id);

    expect(response.body.email).toBe(body.email);
    expect(response.body.addresses).toHaveLength(1);
    expect(response.body.defaultShippingAddressId).toBe(response.body.addresses[0].id);
    expect(response.body.defaultBillingAddressId).toBe(response.body.addresses[0].id);
    expect(response.body.passwordHash).toBeUndefined();
  });

  it('registers a user with two distinct addresses when useSameAddressForBilling is false', async () => {
    const body = validRegisterBody({
      useSameAddressForBilling: false,
      billingCountry: 'US',
      billingStreet: '1600 Amphitheatre Pkwy',
      billingCity: 'Mountain View',
      billingPostalCode: '94043',
    });

    const response = await request(app).post('/api/v1/auth/register').send(body);

    expect(response.status).toBe(201);
    createdUserIds.push(response.body.id);

    expect(response.body.addresses).toHaveLength(2);
    expect(response.body.defaultShippingAddressId).not.toBe(response.body.defaultBillingAddressId);

    const billingAddress = response.body.addresses.find(
      (a: { id: string }) => a.id === response.body.defaultBillingAddressId,
    );
    expect(billingAddress.country).toBe('US');
    expect(billingAddress.postalCode).toBe('94043');
  });

  it('normalizes the email before storing and returning it', async () => {
    const body = validRegisterBody({ email: `  Register-${randomUUID()}@Example.COM  ` });

    const response = await request(app).post('/api/v1/auth/register').send(body);

    expect(response.status).toBe(201);
    createdUserIds.push(response.body.id);

    expect(response.body.email).toBe(body.email.trim().toLowerCase());
  });

  it('rejects a duplicate email with 409 EMAIL_ALREADY_EXISTS', async () => {
    const body = validRegisterBody();

    const first = await request(app).post('/api/v1/auth/register').send(body);
    expect(first.status).toBe(201);
    createdUserIds.push(first.body.id);

    const second = await request(app)
      .post('/api/v1/auth/register')
      .send(validRegisterBody({ email: body.email.toUpperCase() }));

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('rejects an invalid registration body with 400 VALIDATION_ERROR', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send(validRegisterBody({ password: 'short' }));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(response.body.error.details)).toBe(true);
  });

  it('never returns passwordHash', async () => {
    const response = await request(app).post('/api/v1/auth/register').send(validRegisterBody());

    expect(response.status).toBe(201);
    createdUserIds.push(response.body.id);

    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });
});

import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdUserIds: string[] = [];
const KNOWN_PASSWORD = 'Password123';

function uniqueEmail(): string {
  return `login-${randomUUID()}@example.com`;
}

async function registerUser(email: string) {
  const response = await request(app).post('/api/v1/auth/register').send({
    email,
    password: KNOWN_PASSWORD,
    firstName: 'Grace',
    lastName: 'Hopper',
    dateOfBirth: '1985-01-01',
    country: 'GE',
    street: 'Rustaveli Ave 1',
    city: 'Tbilisi',
    postalCode: '0108',
    useSameAddressForBilling: true,
  });

  createdUserIds.push(response.body.id);
  return response.body;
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

describe('POST /api/v1/auth/login', () => {
  it('logs in successfully with correct credentials', async () => {
    const email = uniqueEmail();
    const user = await registerUser(email);

    const response = await request(app).post('/api/v1/auth/login').send({
      email,
      password: KNOWN_PASSWORD,
    });

    expect(response.status).toBe(200);
    expect(typeof response.body.accessToken).toBe('string');
    expect(response.body.accessToken.length).toBeGreaterThan(0);
    expect(response.body.user).toEqual({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    });
    expect(response.body.user.passwordHash).toBeUndefined();
  });

  it('rejects a wrong password with generic 401 INVALID_CREDENTIALS', async () => {
    const email = uniqueEmail();
    await registerUser(email);

    const response = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'WrongPassword123',
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects an unknown email with the same generic 401 INVALID_CREDENTIALS', async () => {
    const response = await request(app).post('/api/v1/auth/login').send({
      email: uniqueEmail(),
      password: KNOWN_PASSWORD,
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns identical error bodies for wrong password and unknown email', async () => {
    const email = uniqueEmail();
    await registerUser(email);

    const wrongPassword = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'WrongPassword123' });

    const unknownEmail = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: uniqueEmail(), password: KNOWN_PASSWORD });

    expect(wrongPassword.status).toBe(unknownEmail.status);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('rejects an invalid login body with 400 VALIDATION_ERROR', async () => {
    const response = await request(app).post('/api/v1/auth/login').send({ email: 'not-an-email' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

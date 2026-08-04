import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdUserIds: string[] = [];
const KNOWN_PASSWORD = 'Password123';

function uniqueEmail(): string {
  return `profile-${randomUUID()}@example.com`;
}

async function registerAndLogin(email: string) {
  const registerRes = await request(app).post('/api/v1/auth/register').send({
    email,
    password: KNOWN_PASSWORD,
    firstName: 'Ada',
    lastName: 'Lovelace',
    dateOfBirth: '1990-05-14',
    country: 'GE',
    street: 'Rustaveli Ave 1',
    city: 'Tbilisi',
    postalCode: '0108',
    useSameAddressForBilling: true,
  });
  createdUserIds.push(registerRes.body.id);

  const loginRes = await request(app).post('/api/v1/auth/login').send({
    email,
    password: KNOWN_PASSWORD,
  });

  return { user: registerRes.body, token: loginRes.body.accessToken as string };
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

describe('GET /api/v1/users/me', () => {
  it('returns the authenticated user’s own profile, including addresses and defaults', async () => {
    const email = uniqueEmail();
    const { user, token } = await registerAndLogin(email);

    const response = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(user);
    expect(response.body.passwordHash).toBeUndefined();
  });

  it('returns 401 UNAUTHORIZED when no Authorization header is sent', async () => {
    const response = await request(app).get('/api/v1/users/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 UNAUTHORIZED for a malformed/invalid token', async () => {
    const response = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', 'Bearer not-a-real-token');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });
});

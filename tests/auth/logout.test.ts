import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdUserIds: string[] = [];
const KNOWN_PASSWORD = 'Password123';

function uniqueEmail(): string {
  return `logout-${randomUUID()}@example.com`;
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

  return { token: loginRes.body.accessToken as string };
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

describe('POST /api/v1/auth/logout', () => {
  it('returns 204 No Content with an empty body for a valid token', async () => {
    const { token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
  });

  it('returns 401 UNAUTHORIZED without a token', async () => {
    const response = await request(app).post('/api/v1/auth/logout');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 UNAUTHORIZED for a malformed token', async () => {
    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', 'Bearer not-a-real-token');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('stays stateless: the same token can be used again after logout', async () => {
    const { token } = await registerAndLogin(uniqueEmail());

    const first = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    const second = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`);

    expect(first.status).toBe(204);
    expect(second.status).toBe(204);
  });

  it('ignores an unexpected request body (no validation middleware applied)', async () => {
    const { token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .send({ unexpected: 'field' });

    expect(response.status).toBe(204);
  });
});

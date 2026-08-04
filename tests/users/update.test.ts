import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdUserIds: string[] = [];
const KNOWN_PASSWORD = 'Password123';

function uniqueEmail(): string {
  return `update-${randomUUID()}@example.com`;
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

describe('PATCH /api/v1/users/me', () => {
  it('updates the profile and returns the updated UserResponse', async () => {
    const email = uniqueEmail();
    const { token } = await registerAndLogin(email);

    const response = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ firstName: 'Grace', lastName: 'Hopper', email, dateOfBirth: '1985-01-01' });

    expect(response.status).toBe(200);
    expect(response.body.firstName).toBe('Grace');
    expect(response.body.lastName).toBe('Hopper');
    expect(response.body.dateOfBirth).toBe('1985-01-01');
    expect(response.body.passwordHash).toBeUndefined();
  });

  it('normalizes the email on update', async () => {
    const email = uniqueEmail();
    const { token } = await registerAndLogin(email);
    const newEmail = `  Updated-${randomUUID()}@Example.COM  `;

    const response = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ firstName: 'Ada', lastName: 'Lovelace', email: newEmail, dateOfBirth: '1990-05-14' });

    expect(response.status).toBe(200);
    expect(response.body.email).toBe(newEmail.trim().toLowerCase());
  });

  it('returns 409 EMAIL_ALREADY_EXISTS when updating to another user’s email', async () => {
    const emailA = uniqueEmail();
    const emailB = uniqueEmail();
    await registerAndLogin(emailB);
    const { token: tokenA } = await registerAndLogin(emailA);

    const response = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ firstName: 'Ada', lastName: 'Lovelace', email: emailB, dateOfBirth: '1990-05-14' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('rejects an invalid body with 400 VALIDATION_ERROR', async () => {
    const email = uniqueEmail();
    const { token } = await registerAndLogin(email);

    const response = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ firstName: '', lastName: 'Hopper', email, dateOfBirth: 'not-a-date' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 401 UNAUTHORIZED without a token', async () => {
    const response = await request(app).patch('/api/v1/users/me').send({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: uniqueEmail(),
      dateOfBirth: '1990-05-14',
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 UNAUTHORIZED if the authenticated user no longer exists', async () => {
    const email = uniqueEmail();
    const { user, token } = await registerAndLogin(email);
    await prisma.address.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });

    const response = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ firstName: 'Ghost', lastName: 'User', email, dateOfBirth: '1990-05-14' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });
});

import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdUserIds: string[] = [];
const KNOWN_PASSWORD = 'Password123';

function uniqueEmail(): string {
  return `password-${randomUUID()}@example.com`;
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

describe('PATCH /api/v1/users/me/password', () => {
  it('changes the password and returns the current UserResponse', async () => {
    const email = uniqueEmail();
    const { token } = await registerAndLogin(email);

    const response = await request(app)
      .patch('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: KNOWN_PASSWORD, newPassword: 'NewPassword456' });

    expect(response.status).toBe(200);
    expect(response.body.email).toBe(email);
    expect(response.body.passwordHash).toBeUndefined();
  });

  it('rejects a wrong current password with 400 INVALID_CURRENT_PASSWORD', async () => {
    const email = uniqueEmail();
    const { token } = await registerAndLogin(email);

    const response = await request(app)
      .patch('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'WrongPassword1', newPassword: 'NewPassword456' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_CURRENT_PASSWORD');
  });

  it('rejects a weak new password with 400 VALIDATION_ERROR', async () => {
    const email = uniqueEmail();
    const { token } = await registerAndLogin(email);

    const response = await request(app)
      .patch('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: KNOWN_PASSWORD, newPassword: 'weak' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 401 UNAUTHORIZED without a token', async () => {
    const response = await request(app)
      .patch('/api/v1/users/me/password')
      .send({ currentPassword: KNOWN_PASSWORD, newPassword: 'NewPassword456' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('makes the old password stop working after a successful change', async () => {
    const email = uniqueEmail();
    const { token } = await registerAndLogin(email);

    await request(app)
      .patch('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: KNOWN_PASSWORD, newPassword: 'NewPassword456' });

    const oldLoginResponse = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: KNOWN_PASSWORD });

    expect(oldLoginResponse.status).toBe(401);
    expect(oldLoginResponse.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('makes the new password work after a successful change', async () => {
    const email = uniqueEmail();
    const { token } = await registerAndLogin(email);

    await request(app)
      .patch('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: KNOWN_PASSWORD, newPassword: 'NewPassword456' });

    const newLoginResponse = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'NewPassword456' });

    expect(newLoginResponse.status).toBe(200);
    expect(typeof newLoginResponse.body.accessToken).toBe('string');
  });
});

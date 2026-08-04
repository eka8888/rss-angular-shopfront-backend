import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdUserIds: string[] = [];
const KNOWN_PASSWORD = 'Password123';

function uniqueEmail(): string {
  return `address-${randomUUID()}@example.com`;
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

const validAddressBody = {
  streetName: '1600 Amphitheatre Pkwy',
  city: 'Mountain View',
  country: 'US',
  postalCode: '94043',
};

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

describe('POST /api/v1/users/me/addresses', () => {
  it('creates an address and returns the full address summary', async () => {
    const { user, token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(validAddressBody);

    expect(response.status).toBe(201);
    expect(response.body.addresses).toHaveLength(2);
    expect(response.body.defaultShippingAddressId).toBe(user.defaultShippingAddressId);
    expect(response.body.defaultBillingAddressId).toBe(user.defaultBillingAddressId);

    const newAddress = response.body.addresses.find(
      (a: { id: string }) => a.id !== user.defaultShippingAddressId,
    );
    expect(newAddress).toMatchObject(validAddressBody);
  });

  it('rejects a postal code that does not match the country format', async () => {
    const { token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validAddressBody, country: 'GE', postalCode: 'not-4-digits' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 401 UNAUTHORIZED without a token', async () => {
    const response = await request(app).post('/api/v1/users/me/addresses').send(validAddressBody);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('PATCH /api/v1/users/me/addresses/:addressId', () => {
  it('updates an owned address', async () => {
    const { user, token } = await registerAndLogin(uniqueEmail());
    const addressId = user.defaultShippingAddressId as string;

    const response = await request(app)
      .patch(`/api/v1/users/me/addresses/${addressId}`)
      .set('Authorization', `Bearer ${token}`)
      .send(validAddressBody);

    expect(response.status).toBe(200);
    const updated = response.body.addresses.find((a: { id: string }) => a.id === addressId);
    expect(updated).toMatchObject(validAddressBody);
  });

  it('returns 404 NOT_FOUND for an address owned by another user', async () => {
    const { user: userA } = await registerAndLogin(uniqueEmail());
    const { token: tokenB } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .patch(`/api/v1/users/me/addresses/${userA.defaultShippingAddressId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send(validAddressBody);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 404 NOT_FOUND for a non-existent addressId', async () => {
    const { token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .patch(`/api/v1/users/me/addresses/${randomUUID()}`)
      .set('Authorization', `Bearer ${token}`)
      .send(validAddressBody);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects a malformed (non-UUID) addressId with 400 VALIDATION_ERROR', async () => {
    const { token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .patch('/api/v1/users/me/addresses/not-a-uuid')
      .set('Authorization', `Bearer ${token}`)
      .send(validAddressBody);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects an invalid body with 400 VALIDATION_ERROR', async () => {
    const { user, token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .patch(`/api/v1/users/me/addresses/${user.defaultShippingAddressId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ streetName: '', city: 'Tbilisi', country: 'GE', postalCode: '0108' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('DELETE /api/v1/users/me/addresses/:addressId', () => {
  it('deletes an owned address and returns the refreshed summary', async () => {
    const { token } = await registerAndLogin(uniqueEmail());
    const createRes = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(validAddressBody);
    const newAddressId = createRes.body.addresses.find(
      (a: { id: string }) => a.id !== createRes.body.defaultShippingAddressId,
    ).id;

    const response = await request(app)
      .delete(`/api/v1/users/me/addresses/${newAddressId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.addresses.map((a: { id: string }) => a.id)).not.toContain(newAddressId);
  });

  it('sets defaultShippingAddressId to null after deleting the current default shipping address', async () => {
    const { user, token } = await registerAndLogin(uniqueEmail());
    const addressId = user.defaultShippingAddressId as string;

    const response = await request(app)
      .delete(`/api/v1/users/me/addresses/${addressId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.addresses).toHaveLength(0);
    expect(response.body.defaultShippingAddressId).toBeNull();
    expect(response.body.defaultBillingAddressId).toBeNull();
  });

  it('returns 404 NOT_FOUND for an address owned by another user', async () => {
    const { user: userA } = await registerAndLogin(uniqueEmail());
    const { token: tokenB } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .delete(`/api/v1/users/me/addresses/${userA.defaultShippingAddressId}`)
      .set('Authorization', `Bearer ${tokenB}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects a malformed (non-UUID) addressId with 400 VALIDATION_ERROR', async () => {
    const { token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .delete('/api/v1/users/me/addresses/not-a-uuid')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 NOT_FOUND (not 500) when two requests delete the same address concurrently', async () => {
    const { token } = await registerAndLogin(uniqueEmail());
    const createRes = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(validAddressBody);
    const addressId = createRes.body.addresses.find(
      (a: { id: string }) => a.id !== createRes.body.defaultShippingAddressId,
    ).id;

    const [first, second] = await Promise.all([
      request(app)
        .delete(`/api/v1/users/me/addresses/${addressId}`)
        .set('Authorization', `Bearer ${token}`),
      request(app)
        .delete(`/api/v1/users/me/addresses/${addressId}`)
        .set('Authorization', `Bearer ${token}`),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 404]);

    const notFoundResponse = first.status === 404 ? first : second;
    expect(notFoundResponse.body.error.code).toBe('NOT_FOUND');
  });
});

describe('PATCH /api/v1/users/me/addresses/:addressId/default-shipping', () => {
  it('switches the default shipping address and unsets the previous one', async () => {
    const { user, token } = await registerAndLogin(uniqueEmail());
    const originalDefaultId = user.defaultShippingAddressId as string;
    const createRes = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(validAddressBody);
    const secondAddressId = createRes.body.addresses.find(
      (a: { id: string }) => a.id !== originalDefaultId,
    ).id;

    const response = await request(app)
      .patch(`/api/v1/users/me/addresses/${secondAddressId}/default-shipping`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.defaultShippingAddressId).toBe(secondAddressId);

    const originalAddress = await prisma.address.findUnique({ where: { id: originalDefaultId } });
    expect(originalAddress?.isDefaultShipping).toBe(false);
  });

  it('returns 404 NOT_FOUND for an address owned by another user', async () => {
    const { user: userA } = await registerAndLogin(uniqueEmail());
    const { token: tokenB } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .patch(`/api/v1/users/me/addresses/${userA.defaultShippingAddressId}/default-shipping`)
      .set('Authorization', `Bearer ${tokenB}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects a malformed (non-UUID) addressId with 400 VALIDATION_ERROR', async () => {
    const { token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .patch('/api/v1/users/me/addresses/not-a-uuid/default-shipping')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 401 UNAUTHORIZED without a token', async () => {
    const { user } = await registerAndLogin(uniqueEmail());

    const response = await request(app).patch(
      `/api/v1/users/me/addresses/${user.defaultShippingAddressId}/default-shipping`,
    );

    expect(response.status).toBe(401);
  });
});

describe('PATCH /api/v1/users/me/addresses/:addressId/default-billing', () => {
  it('switches the default billing address and unsets the previous one', async () => {
    const { user, token } = await registerAndLogin(uniqueEmail());
    const originalDefaultId = user.defaultBillingAddressId as string;
    const createRes = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(validAddressBody);
    const secondAddressId = createRes.body.addresses.find(
      (a: { id: string }) => a.id !== originalDefaultId,
    ).id;

    const response = await request(app)
      .patch(`/api/v1/users/me/addresses/${secondAddressId}/default-billing`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.defaultBillingAddressId).toBe(secondAddressId);

    const originalAddress = await prisma.address.findUnique({ where: { id: originalDefaultId } });
    expect(originalAddress?.isDefaultBilling).toBe(false);
  });

  it('returns 404 NOT_FOUND for an address owned by another user', async () => {
    const { user: userA } = await registerAndLogin(uniqueEmail());
    const { token: tokenB } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .patch(`/api/v1/users/me/addresses/${userA.defaultBillingAddressId}/default-billing`)
      .set('Authorization', `Bearer ${tokenB}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects a malformed (non-UUID) addressId with 400 VALIDATION_ERROR', async () => {
    const { token } = await registerAndLogin(uniqueEmail());

    const response = await request(app)
      .patch('/api/v1/users/me/addresses/not-a-uuid/default-billing')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

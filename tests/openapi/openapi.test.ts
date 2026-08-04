import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

describe('GET /openapi.json', () => {
  it('returns a valid OpenAPI 3.1 document', async () => {
    const response = await request(app).get('/openapi.json');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.openapi).toMatch(/^3\.1/);
    expect(response.body.info.title).toBeTruthy();
  });

  it('documents exactly the implemented endpoints, no more, no less', async () => {
    const response = await request(app).get('/openapi.json');

    expect(Object.keys(response.body.paths).sort()).toEqual(
      [
        '/api/v1/auth/login',
        '/api/v1/auth/register',
        '/api/v1/auth/logout',
        '/api/v1/categories',
        '/api/v1/products',
        '/api/v1/products/{key}',
        '/api/v1/users/me',
        '/api/v1/users/me/password',
        '/api/v1/users/me/addresses',
        '/api/v1/users/me/addresses/{addressId}',
        '/api/v1/users/me/addresses/{addressId}/default-shipping',
        '/api/v1/users/me/addresses/{addressId}/default-billing',
        '/health',
      ].sort(),
    );
  });

  it('documents the status codes required by docs/API_CONTRACT.md for register', async () => {
    const response = await request(app).get('/openapi.json');

    const registerResponses = response.body.paths['/api/v1/auth/register'].post.responses;
    expect(Object.keys(registerResponses).sort()).toEqual(['201', '400', '409', '500'].sort());
  });

  it('documents the status codes required by docs/API_CONTRACT.md for login', async () => {
    const response = await request(app).get('/openapi.json');

    const loginResponses = response.body.paths['/api/v1/auth/login'].post.responses;
    expect(Object.keys(loginResponses).sort()).toEqual(['200', '400', '401', '500'].sort());
  });

  it('documents the status codes required by docs/API_CONTRACT.md for logout and requires bearerAuth', async () => {
    const response = await request(app).get('/openapi.json');

    const logoutOp = response.body.paths['/api/v1/auth/logout'].post;
    expect(logoutOp.security).toEqual([{ bearerAuth: [] }]);
    expect(Object.keys(logoutOp.responses).sort()).toEqual(['204', '401', '500'].sort());
  });

  it('documents the status codes required by docs/API_CONTRACT.md for product listing', async () => {
    const response = await request(app).get('/openapi.json');

    const listResponses = response.body.paths['/api/v1/products'].get.responses;
    expect(Object.keys(listResponses).sort()).toEqual(['200', '400', '500'].sort());
  });

  it('documents the status codes required by docs/API_CONTRACT.md for product detail', async () => {
    const response = await request(app).get('/openapi.json');

    const detailResponses = response.body.paths['/api/v1/products/{key}'].get.responses;
    expect(Object.keys(detailResponses).sort()).toEqual(['200', '404', '500'].sort());
  });

  it('marks all three users/me endpoints as requiring bearerAuth', async () => {
    const response = await request(app).get('/openapi.json');

    const getMe = response.body.paths['/api/v1/users/me'].get;
    const patchMe = response.body.paths['/api/v1/users/me'].patch;
    const patchPassword = response.body.paths['/api/v1/users/me/password'].patch;

    expect(getMe.security).toEqual([{ bearerAuth: [] }]);
    expect(patchMe.security).toEqual([{ bearerAuth: [] }]);
    expect(patchPassword.security).toEqual([{ bearerAuth: [] }]);

    expect(Object.keys(getMe.responses).sort()).toEqual(['200', '401', '500'].sort());
    expect(Object.keys(patchMe.responses).sort()).toEqual(
      ['200', '400', '401', '409', '500'].sort(),
    );
    expect(Object.keys(patchPassword.responses).sort()).toEqual(
      ['200', '400', '401', '500'].sort(),
    );
  });

  it('marks all five address endpoints as requiring bearerAuth with the documented status codes', async () => {
    const response = await request(app).get('/openapi.json');
    const paths = response.body.paths;

    const post = paths['/api/v1/users/me/addresses'].post;
    const patch = paths['/api/v1/users/me/addresses/{addressId}'].patch;
    const del = paths['/api/v1/users/me/addresses/{addressId}'].delete;
    const patchShipping = paths['/api/v1/users/me/addresses/{addressId}/default-shipping'].patch;
    const patchBilling = paths['/api/v1/users/me/addresses/{addressId}/default-billing'].patch;

    for (const op of [post, patch, del, patchShipping, patchBilling]) {
      expect(op.security).toEqual([{ bearerAuth: [] }]);
    }

    expect(Object.keys(post.responses).sort()).toEqual(['201', '400', '401', '500'].sort());
    expect(Object.keys(patch.responses).sort()).toEqual(['200', '400', '401', '404', '500'].sort());
    expect(Object.keys(del.responses).sort()).toEqual(['200', '401', '404', '500'].sort());
    expect(Object.keys(patchShipping.responses).sort()).toEqual(
      ['200', '401', '404', '500'].sort(),
    );
    expect(Object.keys(patchBilling.responses).sort()).toEqual(['200', '401', '404', '500'].sort());
  });

  it('registers the bearerAuth security scheme component', async () => {
    const response = await request(app).get('/openapi.json');

    expect(response.body.components.securitySchemes.bearerAuth).toEqual({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
  });
});

describe('GET /api-docs', () => {
  it('redirects the bare path to a trailing slash', async () => {
    const response = await request(app).get('/api-docs');

    expect(response.status).toBe(301);
    expect(response.headers.location).toBe('/api-docs/');
  });

  it('renders the Swagger UI HTML shell', async () => {
    const response = await request(app).get('/api-docs/');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
  });
});

describe('OpenAPI response schema drift guard', () => {
  const createdUserIds: string[] = [];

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

  it('keeps the documented UserResponse schema in sync with the real register response', async () => {
    const registerResponse = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: `openapi-drift-${randomUUID()}@example.com`,
        password: 'Password123',
        firstName: 'Ada',
        lastName: 'Lovelace',
        dateOfBirth: '1990-05-14',
        country: 'GE',
        street: 'Rustaveli Ave 1',
        city: 'Tbilisi',
        postalCode: '0108',
        useSameAddressForBilling: true,
      });

    expect(registerResponse.status).toBe(201);
    createdUserIds.push(registerResponse.body.id);

    const openApiResponse = await request(app).get('/openapi.json');
    const userResponseSchema = openApiResponse.body.components.schemas.UserResponse.properties;

    const documentedKeys = Object.keys(userResponseSchema).sort();
    const actualKeys = Object.keys(registerResponse.body).sort();

    expect(actualKeys).toEqual(documentedKeys);
  });
});

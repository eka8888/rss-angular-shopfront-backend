import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdProductIds: string[] = [];

afterEach(async () => {
  if (createdProductIds.length === 0) {
    return;
  }
  await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
  createdProductIds.length = 0;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('GET /api/v1/products/:key', () => {
  it('returns the product matching the key', async () => {
    const product = await prisma.product.create({
      data: {
        key: `mug-${randomUUID()}`,
        name: 'Ceramic Mug',
        price: 24.99,
        description: 'A handmade mug',
        imageUrl: 'https://example.com/mug.jpg',
        detailedImageUrl: 'https://example.com/mug-detail.jpg',
      },
    });
    createdProductIds.push(product.id);

    const response = await request(app).get(`/api/v1/products/${product.key}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: product.key,
      name: 'Ceramic Mug',
      price: 24.99,
      description: 'A handmade mug',
      categoryId: null,
      image: 'https://example.com/mug.jpg',
      detailedImage: 'https://example.com/mug-detail.jpg',
      createdAt: product.createdAt.toISOString(),
      lastModifiedAt: product.updatedAt.toISOString(),
    });
  });

  it('returns 404 NOT_FOUND for an unknown key', async () => {
    const response = await request(app).get(`/api/v1/products/does-not-exist-${randomUUID()}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('does not require authentication', async () => {
    const product = await prisma.product.create({
      data: { key: `auth-check-${randomUUID()}`, name: 'Test Product', price: 9.99 },
    });
    createdProductIds.push(product.id);

    const response = await request(app).get(`/api/v1/products/${product.key}`);

    expect(response.status).toBe(200);
  });

  it('rejects a key longer than 200 characters with 400 VALIDATION_ERROR', async () => {
    const response = await request(app).get(`/api/v1/products/${'a'.repeat(201)}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('trims surrounding whitespace from the key before lookup', async () => {
    const product = await prisma.product.create({
      data: { key: `trim-check-${randomUUID()}`, name: 'Test Product', price: 9.99 },
    });
    createdProductIds.push(product.id);

    const response = await request(app).get(`/api/v1/products/%20${product.key}%20`);

    expect(response.status).toBe(200);
    expect(response.body.id).toBe(product.key);
  });
});

import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdProductIds: string[] = [];
const createdCategoryIds: string[] = [];

async function createProduct(
  overrides: Partial<Parameters<typeof prisma.product.create>[0]['data']> = {},
) {
  const product = await prisma.product.create({
    data: {
      key: `product-${randomUUID()}`,
      name: `Product ${randomUUID()}`,
      price: 19.99,
      ...overrides,
    },
  });
  createdProductIds.push(product.id);
  return product;
}

async function createCategory() {
  const category = await prisma.category.create({ data: { name: `Category ${randomUUID()}` } });
  createdCategoryIds.push(category.id);
  return category;
}

afterEach(async () => {
  if (createdProductIds.length > 0) {
    await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
    createdProductIds.length = 0;
  }
  if (createdCategoryIds.length > 0) {
    await prisma.category.deleteMany({ where: { id: { in: createdCategoryIds } } });
    createdCategoryIds.length = 0;
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('GET /api/v1/products', () => {
  it('does not require authentication', async () => {
    const response = await request(app).get('/api/v1/products');
    expect(response.status).toBe(200);
  });

  it('returns items with exactly the documented fields and a meta envelope', async () => {
    const product = await createProduct({ price: 24.99, description: 'A nice mug' });

    const response = await request(app).get('/api/v1/products');

    expect(response.status).toBe(200);
    expect(response.body.meta).toEqual({ total: expect.any(Number), limit: 50, offset: 0 });

    const found = response.body.items.find((p: { id: string }) => p.id === product.key);
    expect(found).toBeDefined();
    expect(Object.keys(found).sort()).toEqual(
      [
        'id',
        'name',
        'price',
        'description',
        'categoryId',
        'image',
        'detailedImage',
        'createdAt',
        'lastModifiedAt',
      ].sort(),
    );
    expect(typeof found.price).toBe('number');
    expect(found.price).toBe(24.99);
  });

  it('returns null for description and categoryId when not set', async () => {
    const product = await createProduct();

    const response = await request(app).get('/api/v1/products');

    const found = response.body.items.find((p: { id: string }) => p.id === product.key);
    expect(found.description).toBeNull();
    expect(found.categoryId).toBeNull();
  });

  it('matches search against the product name', async () => {
    const uniqueWord = `Zylophone${randomUUID().slice(0, 8)}`;
    const product = await createProduct({ name: `${uniqueWord} Deluxe` });

    const response = await request(app).get(`/api/v1/products?search=${uniqueWord}`);

    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].id).toBe(product.key);
  });

  it('matches search against the product description', async () => {
    const uniqueWord = `Wobblesnort${randomUUID().slice(0, 8)}`;
    const product = await createProduct({ description: `Contains ${uniqueWord} inside` });

    const response = await request(app).get(`/api/v1/products?search=${uniqueWord}`);

    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].id).toBe(product.key);
  });

  it('filters by categoryId', async () => {
    const category = await createCategory();
    const inCategory = await createProduct({ categoryId: category.id });
    await createProduct(); // no category — should not appear in filtered results

    const response = await request(app).get(`/api/v1/products?categoryId=${category.id}`);

    expect(response.body.items.map((p: { id: string }) => p.id)).toEqual([inCategory.key]);
  });

  it('rejects a malformed categoryId with 400 VALIDATION_ERROR', async () => {
    const response = await request(app).get('/api/v1/products?categoryId=not-a-uuid');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a non-numeric limit with 400 VALIDATION_ERROR', async () => {
    const response = await request(app).get('/api/v1/products?limit=abc');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a limit above the documented max of 100', async () => {
    const response = await request(app).get('/api/v1/products?limit=101');

    expect(response.status).toBe(400);
  });

  it('rejects a negative offset', async () => {
    const response = await request(app).get('/api/v1/products?offset=-1');

    expect(response.status).toBe(400);
  });

  it('respects limit and offset for pagination', async () => {
    const uniqueWord = `Paginate${randomUUID().slice(0, 8)}`;
    const products = await Promise.all([
      createProduct({ name: `${uniqueWord} A` }),
      createProduct({ name: `${uniqueWord} B` }),
      createProduct({ name: `${uniqueWord} C` }),
    ]);

    const page1 = await request(app).get(`/api/v1/products?search=${uniqueWord}&limit=2&offset=0`);
    const page2 = await request(app).get(`/api/v1/products?search=${uniqueWord}&limit=2&offset=2`);

    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.meta).toEqual({ total: 3, limit: 2, offset: 0 });
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.meta).toEqual({ total: 3, limit: 2, offset: 2 });

    const allReturnedKeys = [...page1.body.items, ...page2.body.items].map(
      (p: { id: string }) => p.id,
    );
    expect(allReturnedKeys.sort()).toEqual(products.map((p) => p.key).sort());
  });
});

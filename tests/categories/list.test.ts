import { afterAll, afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const createdCategoryIds: string[] = [];

afterEach(async () => {
  if (createdCategoryIds.length === 0) {
    return;
  }
  await prisma.category.deleteMany({ where: { id: { in: createdCategoryIds } } });
  createdCategoryIds.length = 0;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('GET /api/v1/categories', () => {
  it('returns categories with exactly the documented fields', async () => {
    const category = await prisma.category.create({
      data: { name: 'Tableware', key: `tableware-${randomUUID()}`, imageUrl: null },
    });
    createdCategoryIds.push(category.id);

    const response = await request(app).get('/api/v1/categories');

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);

    const found = response.body.find((c: { id: string }) => c.id === category.id);
    expect(found).toBeDefined();
    expect(Object.keys(found).sort()).toEqual(['id', 'imageUrl', 'key', 'name'].sort());
    expect(found).toEqual({
      id: category.id,
      key: category.key,
      name: 'Tableware',
      imageUrl: null,
    });
  });

  it('does not require authentication', async () => {
    const response = await request(app).get('/api/v1/categories');

    expect(response.status).toBe(200);
  });

  it('returns a category with a null key when none was set', async () => {
    const category = await prisma.category.create({
      data: { name: `Unkeyed ${randomUUID()}` },
    });
    createdCategoryIds.push(category.id);

    const response = await request(app).get('/api/v1/categories');

    const found = response.body.find((c: { id: string }) => c.id === category.id);
    expect(found.key).toBeNull();
  });
});

import type { Prisma, Product } from '@prisma/client';
import { prisma } from '../../config/db.js';

export interface FindManyParams {
  search?: string;
  categoryId?: string;
  limit: number;
  offset: number;
}

export async function findMany(
  params: FindManyParams,
): Promise<{ items: Product[]; total: number }> {
  const where: Prisma.ProductWhereInput = {};

  if (params.categoryId) {
    where.categoryId = params.categoryId;
  }

  if (params.search) {
    where.OR = [
      { name: { contains: params.search, mode: 'insensitive' } },
      { description: { contains: params.search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      take: params.limit,
      skip: params.offset,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.product.count({ where }),
  ]);

  return { items, total };
}

export function findByKey(key: string): Promise<Product | null> {
  return prisma.product.findUnique({ where: { key } });
}

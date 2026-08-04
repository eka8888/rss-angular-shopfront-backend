import type { Category } from '@prisma/client';
import { prisma } from '../../config/db.js';

export function findAll(): Promise<Category[]> {
  return prisma.category.findMany({ orderBy: { name: 'asc' } });
}

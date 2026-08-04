import { z } from 'zod';

export const productListQuerySchema = z.object({
  search: z.string().trim().min(1).optional(),
  categoryId: z.string().uuid('categoryId must be a valid UUID').optional(),
  limit: z.coerce.number().int().min(0).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;

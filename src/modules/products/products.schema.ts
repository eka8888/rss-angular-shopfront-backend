import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

extendZodWithOpenApi(z);

export const productListQuerySchema = z.object({
  search: z.string().trim().min(1).optional(),
  categoryId: z.string().uuid('categoryId must be a valid UUID').optional(),
  limit: z.coerce.number().int().min(0).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;

// Shared with src/openapi/paths.ts, the same way addressIdParamsSchema is shared for
// the address routes, so the documented parameter shape and the runtime validation
// can never drift apart.
export const productKeyParamsSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1, 'key is required')
    .max(200, 'key is too long')
    .openapi({ example: 'ceramic-mug' }),
});

export type ProductKeyParams = z.infer<typeof productKeyParamsSchema>;

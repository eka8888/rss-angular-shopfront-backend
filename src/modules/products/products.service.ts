import type { Product } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import * as productsRepository from './products.repository.js';
import type { ProductListQuery } from './products.schema.js';
import type { ProductListResponse, ProductResponse } from './products.types.js';

function toProductResponse(product: Product): ProductResponse {
  return {
    id: product.key,
    name: product.name,
    price: Number(product.price),
    description: product.description,
    categoryId: product.categoryId,
    image: product.imageUrl,
    detailedImage: product.detailedImageUrl,
    createdAt: product.createdAt.toISOString(),
    lastModifiedAt: product.updatedAt.toISOString(),
  };
}

export async function listProducts(query: ProductListQuery): Promise<ProductListResponse> {
  const { items, total } = await productsRepository.findMany(query);

  return {
    items: items.map(toProductResponse),
    meta: {
      total,
      limit: query.limit,
      offset: query.offset,
    },
  };
}

export async function getProductByKey(key: string): Promise<ProductResponse> {
  const product = await productsRepository.findByKey(key);

  if (!product) {
    throw new AppError(404, 'NOT_FOUND', `No product found with key '${key}'`);
  }

  return toProductResponse(product);
}

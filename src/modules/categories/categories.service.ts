import type { Category } from '@prisma/client';
import * as categoriesRepository from './categories.repository.js';
import type { CategoryResponse } from './categories.types.js';

function toCategoryResponse(category: Category): CategoryResponse {
  return {
    id: category.id,
    key: category.key,
    name: category.name,
    imageUrl: category.imageUrl,
  };
}

export async function listCategories(): Promise<CategoryResponse[]> {
  const categories = await categoriesRepository.findAll();
  return categories.map(toCategoryResponse);
}

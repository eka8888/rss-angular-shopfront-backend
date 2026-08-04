import type { Request, Response } from 'express';
import * as categoriesService from './categories.service.js';

export async function list(_req: Request, res: Response): Promise<void> {
  const categories = await categoriesService.listCategories();
  res.status(200).json(categories);
}

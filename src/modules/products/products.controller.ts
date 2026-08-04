import type { Request, Response } from 'express';
import * as productsService from './products.service.js';
import type { ProductListQuery } from './products.schema.js';

export async function list(_req: Request, res: Response): Promise<void> {
  const query = res.locals.query as ProductListQuery;
  const result = await productsService.listProducts(query);
  res.status(200).json(result);
}

export async function getByKey(req: Request, res: Response): Promise<void> {
  const key = req.params.key as string;
  const product = await productsService.getProductByKey(key);
  res.status(200).json(product);
}

import { Router } from 'express';
import { validateQuery } from '../../middleware/validate-query.js';
import * as productsController from './products.controller.js';
import { productListQuerySchema } from './products.schema.js';

export const productsRouter = Router();

productsRouter.get('/', validateQuery(productListQuerySchema), productsController.list);
productsRouter.get('/:key', productsController.getByKey);

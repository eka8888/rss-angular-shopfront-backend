import { Router } from 'express';
import { validateParams } from '../../middleware/validate-params.js';
import { validateQuery } from '../../middleware/validate-query.js';
import * as productsController from './products.controller.js';
import { productKeyParamsSchema, productListQuerySchema } from './products.schema.js';

export const productsRouter = Router();

productsRouter.get('/', validateQuery(productListQuerySchema), productsController.list);
productsRouter.get('/:key', validateParams(productKeyParamsSchema), productsController.getByKey);

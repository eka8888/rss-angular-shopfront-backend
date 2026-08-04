import { Router } from 'express';
import * as categoriesController from './categories.controller.js';

export const categoriesRouter = Router();

categoriesRouter.get('/', categoriesController.list);

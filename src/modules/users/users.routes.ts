import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody } from '../../middleware/validate-body.js';
import * as usersController from './users.controller.js';
import { changePasswordBodySchema, updateUserBodySchema } from './users.schema.js';
import { addressRouter } from './users.address.routes.js';

export const usersRouter = Router();

usersRouter.use(authenticate);

usersRouter.get('/me', usersController.getMe);
usersRouter.patch('/me', validateBody(updateUserBodySchema), usersController.updateMe);
usersRouter.patch(
  '/me/password',
  validateBody(changePasswordBodySchema),
  usersController.changePassword,
);
usersRouter.use('/me/addresses', addressRouter);

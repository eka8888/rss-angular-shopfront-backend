import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authRateLimiter } from '../../middleware/rate-limit.js';
import { validateBody } from '../../middleware/validate-body.js';
import * as authController from './auth.controller.js';
import { loginBodySchema, registerBodySchema } from './auth.schema.js';

export const authRouter = Router();

authRouter.post(
  '/register',
  authRateLimiter,
  validateBody(registerBodySchema),
  authController.register,
);
authRouter.post('/login', authRateLimiter, validateBody(loginBodySchema), authController.login);
authRouter.post('/logout', authenticate, authController.logout);

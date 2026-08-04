import type { Request } from 'express';
import { AppError } from './errors/app-error.js';

export function getAuthenticatedUserId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }
  return req.user.id;
}

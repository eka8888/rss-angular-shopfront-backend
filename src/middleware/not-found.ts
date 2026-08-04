import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../shared/errors/app-error.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'NOT_FOUND', `No route matches ${req.method} ${req.originalUrl}`));
}

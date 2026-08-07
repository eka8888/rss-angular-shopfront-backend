import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../shared/errors/app-error.js';

export function validateParams(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      next(new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details));
      return;
    }

    // Unlike req.query (getter-only in Express 5 — see validate-query.ts), req.params
    // remains a plain writable object, so the parsed/transformed result can be written
    // back in place, the same way validateBody reassigns req.body. This matters the
    // moment a params schema coerces or transforms its input (e.g. trims a slug): without
    // this, downstream code would silently see the raw, untransformed value instead.
    Object.assign(req.params, result.data);
    next();
  };
}

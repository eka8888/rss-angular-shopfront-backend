import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../shared/errors/app-error.js';

// body-parser (used internally by express.json()) throws a SyntaxError with a
// `status`/`statusCode` of 400 when the request body isn't valid JSON. Without this
// check that error falls through to the generic 500 branch below, which is wrong —
// malformed input is a client error, not a server fault.
function isMalformedJsonError(err: unknown): err is SyntaxError {
  return (
    err instanceof SyntaxError && 'status' in err && (err as { status?: unknown }).status === 400
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  if (isMalformedJsonError(err)) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Malformed JSON in request body',
        details: [],
      },
    });
    return;
  }

  console.error(err);

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred.',
      details: [],
    },
  });
}

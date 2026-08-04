import type { NextFunction, Request, Response } from 'express';
import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import { env } from '../config/env.js';

// 15-minute window, 10 attempts: generous enough for a legitimate user who mistypes a
// password a few times, tight enough to blunt credential-stuffing / brute-force attempts
// against /auth/login and /auth/register, which share this single limiter instance.
export function createAuthRateLimiter(): RateLimitRequestHandler {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many attempts. Please try again later.',
        details: [],
      },
    },
  });
}

function passThrough(_req: Request, _res: Response, next: NextFunction): void {
  next();
}

// Disabled in the test environment: the integration suite registers/logs in far more
// times per run than a real client would, which would otherwise make unrelated test
// files flaky. Production and development always get the real limiter. The limiter's
// own behavior is verified directly in tests/middleware/rate-limit.test.ts, which uses
// createAuthRateLimiter() on an isolated app rather than this exported instance.
export const authRateLimiter: RateLimitRequestHandler | typeof passThrough =
  env.NODE_ENV === 'test' ? passThrough : createAuthRateLimiter();

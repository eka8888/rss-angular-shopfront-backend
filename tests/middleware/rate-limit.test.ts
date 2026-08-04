import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createAuthRateLimiter } from '../../src/middleware/rate-limit.js';

// createAuthRateLimiter() is exercised directly on a throwaway app (rather than the
// shared app.ts singleton) so each test gets its own isolated store. The real route
// wiring in src/modules/auth/auth.routes.ts uses this same factory in production and
// development, and a passthrough no-op in the test environment — see rate-limit.ts.
function buildTestApp() {
  const app = express();
  app.use('/limited', createAuthRateLimiter(), (_req, res) => {
    res.status(200).json({ ok: true });
  });
  return app;
}

describe('createAuthRateLimiter', () => {
  it('allows requests up to the configured limit, then returns 429 with the standard error shape', async () => {
    const app = buildTestApp();

    for (let i = 0; i < 10; i += 1) {
      const response = await request(app).get('/limited');
      expect(response.status).toBe(200);
    }

    const blocked = await request(app).get('/limited');

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      error: {
        code: 'RATE_LIMITED',
        message: expect.any(String),
        details: [],
      },
    });
  });

  it('sets standard RateLimit headers and omits the legacy X-RateLimit-* headers', async () => {
    const app = buildTestApp();

    const response = await request(app).get('/limited');

    expect(response.headers).toHaveProperty('ratelimit-limit');
    expect(response.headers).not.toHaveProperty('x-ratelimit-limit');
  });
});

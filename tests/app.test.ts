import { describe, expect, it } from 'vitest';
import request from 'supertest'; //Supertest არის ინსტრუმენტი, რომელიც API-ს უგზავნის HTTP Request-ებს.ისევე როგორც Postman.
import { app } from '../src/app.js'; //აქ შემოგაქვს Express Application.

describe('app foundation', () => {
  it('returns ok on GET /health', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('returns the standard error shape for an unknown route', async () => {
    const response = await request(app).get('/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: expect.any(String),
        details: [],
      },
    });
  });

  it('returns 400 VALIDATION_ERROR (not 500) for a malformed JSON request body', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "broken@example.com", "password":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: expect.any(String),
        details: [],
      },
    });
  });

  it('sets security headers via helmet', async () => {
    const response = await request(app).get('/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-dns-prefetch-control']).toBe('off');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});

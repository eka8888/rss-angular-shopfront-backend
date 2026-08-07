import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { validateParams } from '../../src/middleware/validate-params.js';
import { AppError } from '../../src/shared/errors/app-error.js';

function createMockReq(params: Record<string, string>): Request {
  return { params } as unknown as Request;
}

function getNextErrorArg(next: ReturnType<typeof vi.fn>): AppError {
  const call = next.mock.calls[0];
  if (!call) {
    throw new Error('expected next() to have been called');
  }
  return call[0] as AppError;
}

describe('validateParams middleware', () => {
  it('calls next() with no error when params match the schema', () => {
    const schema = z.object({ id: z.string().uuid() });
    const req = createMockReq({ id: '3fa85f64-5717-4562-b3fc-2c963f66afa6' });
    const next = vi.fn();

    validateParams(schema)(req, {} as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith();
  });

  it('calls next() with a 400 VALIDATION_ERROR AppError when params fail the schema', () => {
    const schema = z.object({ id: z.string().uuid() });
    const req = createMockReq({ id: 'not-a-uuid' });
    const next = vi.fn();

    validateParams(schema)(req, {} as Response, next as NextFunction);

    const error = getNextErrorArg(next);
    expect(error).toBeInstanceOf(AppError);
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.details).toEqual([{ field: 'id', message: expect.any(String) }]);
  });

  // Regression test for the fix: req.params used to be left untouched after validation,
  // so a transforming schema (e.g. .trim()) would validate correctly but downstream
  // code would still see the original, untransformed raw value.
  it('writes the parsed/transformed value back onto req.params, not just the raw input', () => {
    const schema = z.object({ slug: z.string().trim() });
    const req = createMockReq({ slug: '  padded-value  ' });
    const next = vi.fn();

    validateParams(schema)(req, {} as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith();
    expect(req.params.slug).toBe('padded-value');
  });
});

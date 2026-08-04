import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { authenticate } from '../../src/middleware/authenticate.js';
import { signAccessToken } from '../../src/shared/jwt.js';
import { AppError } from '../../src/shared/errors/app-error.js';
import { env } from '../../src/config/env.js';

function createMockReq(authorizationHeader?: string): Request {
  return { headers: { authorization: authorizationHeader } } as unknown as Request;
}

function getNextErrorArg(next: ReturnType<typeof vi.fn>): AppError {
  const call = next.mock.calls[0];
  if (!call) {
    throw new Error('expected next() to have been called');
  }
  return call[0] as AppError;
}

describe('authenticate middleware', () => {
  it('sets req.user and calls next() with no error for a valid token', () => {
    const token = signAccessToken({ sub: 'user-123' });
    const req = createMockReq(`Bearer ${token}`);
    const next = vi.fn();

    authenticate(req, {} as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({ id: 'user-123' });
  });

  it('calls next() with a 401 AppError when the header is missing', () => {
    const req = createMockReq(undefined);
    const next = vi.fn();

    authenticate(req, {} as Response, next as NextFunction);

    expect(next).toHaveBeenCalledTimes(1);
    const error = getNextErrorArg(next);
    expect(error).toBeInstanceOf(AppError);
    expect(error.statusCode).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
    expect(req.user).toBeUndefined();
  });

  it('calls next() with a 401 AppError when the scheme is not Bearer', () => {
    const req = createMockReq('Basic dXNlcjpwYXNz');
    const next = vi.fn();

    authenticate(req, {} as Response, next as NextFunction);

    const error = getNextErrorArg(next);
    expect(error.statusCode).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
  });

  it('calls next() with a 401 AppError for a malformed token', () => {
    const req = createMockReq('Bearer not-a-real-token');
    const next = vi.fn();

    authenticate(req, {} as Response, next as NextFunction);

    const error = getNextErrorArg(next);
    expect(error.statusCode).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
    expect(req.user).toBeUndefined();
  });

  it('calls next() with a 401 AppError for an expired token', () => {
    const expiredToken = jwt.sign({ sub: 'user-123' }, env.JWT_SECRET, { expiresIn: -10 });
    const req = createMockReq(`Bearer ${expiredToken}`);
    const next = vi.fn();

    authenticate(req, {} as Response, next as NextFunction);

    const error = getNextErrorArg(next);
    expect(error.statusCode).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
  });

  it('returns the same statusCode and code for a missing header vs an invalid token', () => {
    const missingReq = createMockReq(undefined);
    const nextMissing = vi.fn();
    authenticate(missingReq, {} as Response, nextMissing as NextFunction);

    const invalidReq = createMockReq('Bearer garbage');
    const nextInvalid = vi.fn();
    authenticate(invalidReq, {} as Response, nextInvalid as NextFunction);

    const errMissing = getNextErrorArg(nextMissing);
    const errInvalid = getNextErrorArg(nextInvalid);
    expect(errMissing.statusCode).toBe(errInvalid.statusCode);
    expect(errMissing.code).toBe(errInvalid.code);
  });
});

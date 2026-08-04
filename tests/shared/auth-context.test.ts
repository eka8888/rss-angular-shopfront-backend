import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { getAuthenticatedUserId } from '../../src/shared/auth-context.js';
import { AppError } from '../../src/shared/errors/app-error.js';

describe('getAuthenticatedUserId', () => {
  it('returns req.user.id when authentication context is present', () => {
    const req = { user: { id: 'user-123' } } as Request;

    expect(getAuthenticatedUserId(req)).toBe('user-123');
  });

  it('throws AppError(401) when req.user is missing', () => {
    const req = {} as Request;

    expect(() => getAuthenticatedUserId(req)).toThrow(AppError);

    try {
      getAuthenticatedUserId(req);
      throw new Error('expected getAuthenticatedUserId to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).statusCode).toBe(401);
      expect((error as AppError).code).toBe('UNAUTHORIZED');
    }
  });
});

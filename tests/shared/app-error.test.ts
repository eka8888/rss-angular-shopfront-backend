import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/shared/errors/app-error.js';

describe('AppError', () => {
  it('sets name to "AppError" instead of the generic "Error"', () => {
    const error = new AppError(404, 'NOT_FOUND', 'Not found');

    expect(error.name).toBe('AppError');
  });

  it('keeps statusCode, code, and details accessible', () => {
    const details = [{ field: 'email', message: 'Invalid email address' }];
    const error = new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details);

    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.details).toEqual(details);
  });

  it('defaults details to an empty array when omitted', () => {
    const error = new AppError(401, 'UNAUTHORIZED', 'Authentication required');

    expect(error.details).toEqual([]);
  });

  it('is an instance of Error and produces a stack trace starting with its own name', () => {
    const error = new AppError(500, 'INTERNAL_SERVER_ERROR', 'Oops');

    expect(error).toBeInstanceOf(Error);
    expect(error.stack?.startsWith('AppError: Oops')).toBe(true);
  });
});

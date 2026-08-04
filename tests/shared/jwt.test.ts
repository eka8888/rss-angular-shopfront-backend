import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { signAccessToken, verifyAccessToken } from '../../src/shared/jwt.js';
import { env } from '../../src/config/env.js';

describe('signAccessToken / verifyAccessToken', () => {
  it('round-trips a payload', () => {
    const token = signAccessToken({ sub: 'user-123' });
    const payload = verifyAccessToken(token);

    expect(payload).toEqual({ sub: 'user-123' });
  });

  it('produces a token with an exp claim', () => {
    const token = signAccessToken({ sub: 'user-123' });
    const decoded = jwt.decode(token) as { exp?: number };

    expect(typeof decoded.exp).toBe('number');
  });

  it('throws on a malformed token', () => {
    expect(() => verifyAccessToken('not-a-jwt')).toThrow();
  });

  it('throws on a token signed with a different secret', () => {
    const foreignToken = jwt.sign({ sub: 'user-123' }, 'a-completely-different-secret-value', {
      expiresIn: '1h',
    });

    expect(() => verifyAccessToken(foreignToken)).toThrow();
  });

  it('throws on an expired token', () => {
    const expiredToken = jwt.sign({ sub: 'user-123' }, env.JWT_SECRET, { expiresIn: -10 });

    expect(() => verifyAccessToken(expiredToken)).toThrow();
  });

  it('throws when the payload has no sub claim', () => {
    const noSubToken = jwt.sign({ foo: 'bar' }, env.JWT_SECRET, { expiresIn: '1h' });

    expect(() => verifyAccessToken(noSubToken)).toThrow();
  });
});

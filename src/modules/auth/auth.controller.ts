import type { Request, Response } from 'express';
import * as authService from './auth.service.js';
import type { LoginBody, RegisterBody } from './auth.schema.js';

export async function register(req: Request, res: Response): Promise<void> {
  const body = req.body as RegisterBody;
  const user = await authService.register(body);
  res.status(201).json(user);
}

export async function login(req: Request, res: Response): Promise<void> {
  const body = req.body as LoginBody;
  const result = await authService.login(body);
  res.status(200).json(result);
}

// Stateless no-op: the JWT design has no server-side session store, so there is
// nothing to invalidate here. authenticate() already rejects missing/invalid
// tokens with 401 before this handler runs; success just means "token was valid."
export function logout(_req: Request, res: Response): void {
  res.status(204).send();
}

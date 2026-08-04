import type { Request, Response } from 'express';
import { getAuthenticatedUserId } from '../../shared/auth-context.js';
import * as usersService from './users.service.js';
import type { ChangePasswordBody, UpdateUserBody } from './users.schema.js';

export async function getMe(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const profile = await usersService.getProfile(userId);
  res.status(200).json(profile);
}

export async function updateMe(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const body = req.body as UpdateUserBody;
  const profile = await usersService.updateProfile(userId, body);
  res.status(200).json(profile);
}

export async function changePassword(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const body = req.body as ChangePasswordBody;
  const profile = await usersService.changePassword(userId, body);
  res.status(200).json(profile);
}

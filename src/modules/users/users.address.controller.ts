import type { Request, Response } from 'express';
import { getAuthenticatedUserId } from '../../shared/auth-context.js';
import * as addressService from './users.address.service.js';
import type { AddressRequestBody } from './users.address.schema.js';

export async function create(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const body = req.body as AddressRequestBody;
  const summary = await addressService.addAddress(userId, body);
  res.status(201).json(summary);
}

export async function update(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const addressId = req.params.addressId as string;
  const body = req.body as AddressRequestBody;
  const summary = await addressService.updateAddress(userId, addressId, body);
  res.status(200).json(summary);
}

export async function remove(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const addressId = req.params.addressId as string;
  const summary = await addressService.deleteAddress(userId, addressId);
  res.status(200).json(summary);
}

export async function setDefaultShipping(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const addressId = req.params.addressId as string;
  const summary = await addressService.setDefaultShipping(userId, addressId);
  res.status(200).json(summary);
}

export async function setDefaultBilling(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const addressId = req.params.addressId as string;
  const summary = await addressService.setDefaultBilling(userId, addressId);
  res.status(200).json(summary);
}

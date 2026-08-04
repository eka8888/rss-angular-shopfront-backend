import { Router } from 'express';
import { validateBody } from '../../middleware/validate-body.js';
import { validateParams } from '../../middleware/validate-params.js';
import * as addressController from './users.address.controller.js';
import { addressIdParamsSchema, addressRequestBodySchema } from './users.address.schema.js';

export const addressRouter = Router();

const validateAddressId = validateParams(addressIdParamsSchema);

addressRouter.post('/', validateBody(addressRequestBodySchema), addressController.create);
addressRouter.patch(
  '/:addressId',
  validateAddressId,
  validateBody(addressRequestBodySchema),
  addressController.update,
);
addressRouter.delete('/:addressId', validateAddressId, addressController.remove);
addressRouter.patch(
  '/:addressId/default-shipping',
  validateAddressId,
  addressController.setDefaultShipping,
);
addressRouter.patch(
  '/:addressId/default-billing',
  validateAddressId,
  addressController.setDefaultBilling,
);

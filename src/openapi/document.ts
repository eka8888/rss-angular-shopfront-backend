import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { registry } from './registry.js';
import './schemas.js';
import './paths.js';

const generator = new OpenApiGeneratorV31(registry.definitions);

export const openApiDocument = generator.generateDocument({
  openapi: '3.1.0',
  info: {
    title: 'ShopFront API',
    version: '1.0.0',
    description:
      'Backend API for the ShopFront Angular frontend. docs/API_CONTRACT.md is the authored source of truth; this document is generated from the implementation.',
  },
  servers: [{ url: '/' }],
});

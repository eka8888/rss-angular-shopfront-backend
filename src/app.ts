import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { categoriesRouter } from './modules/categories/categories.routes.js';
import { productsRouter } from './modules/products/products.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { openApiRouter } from './openapi/routes.js';

export function createApp(): Express {
  const app = express();

  app.use(
    helmet({
      // Swagger UI (mounted below via openApiRouter at /api-docs) bootstraps itself
      // with inline scripts/styles that Helmet's default CSP would block, and this
      // project has no other HTML surface for a CSP to protect — every other route
      // returns JSON. Disabling it here keeps the config simple instead of hand-tuning
      // an allowlist just for Swagger's inline content. Every other Helmet protection
      // (X-Content-Type-Options, X-Frame-Options, HSTS, etc.) stays on.
      contentSecurityPolicy: false,
    }),
  );
  app.use(cors({ origin: env.CORS_ORIGIN })); //აქ აერთებ cors middleware-ს.CORS განსაზღვრავს, რომელი frontend მისამართიდან შეიძლება backend-ზე მოთხოვნის გამოგზავნა.
  app.use(express.json()); //ეს middleware კითხულობს JSON ფორმატით გამოგზავნილ request body-ს.

  // Ops-only smoke-test route, outside the /api/v1 surface defined in docs/API_CONTRACT.md.
  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/v1/auth', authRouter); //აქ Express აპლიკაციას აერთებ authRouter-ს.
  //ყველა route, რომელიც authRouter-შია, მიიღებს prefix-ს:/api/v1/auth
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/products', productsRouter);
  app.use('/api/v1/users', usersRouter);
  app.use(openApiRouter); //ეს ხაზი შენს Express აპლიკაციაში OpenAPI/Swagger-ის router-ს აერთებს.

  app.use(notFoundHandler); //ეს middleware იჭერს ყველა მოთხოვნას, რომლის route არ არსებობს.
  app.use(errorHandler);

  return app;
}

export const app = createApp();

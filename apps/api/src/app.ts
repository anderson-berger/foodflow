// Ponto único de montagem da aplicação (spec 000, 6.4).
import { Hono } from 'hono';
import { registerAppearanceRoutes } from './modules/appearance/index.js';
import { registerCouponsPublicRoutes, registerCouponsRoutes } from './modules/coupons/index.js';
import { registerCatalogAvailabilityRoutes } from './modules/catalog-availability/index.js';
import { registerPlatformAdminRoutes } from './modules/platform-admin/index.js';
import { registerMenuPublicRoutes } from './modules/menu/index.js';
import { registerOrdersPublicRoutes, registerOrdersStaffRoutes } from './modules/orders/index.js';
import { registerMenuRoutes } from './modules/menu/index.js';
import {
  registerPizzaCatalogPublicRoutes,
  registerPizzaCatalogRoutes,
} from './modules/pizza-catalog/index.js';
import {
  registerProductCatalogPublicRoutes,
  registerProductCatalogRoutes,
} from './modules/product-catalog/index.js';
import {
  registerUnitOperationRoutes,
  registerUnitsPublicRoutes,
  registerUnitsRoutes,
} from './modules/units/index.js';
import { registerAuthRoutes } from './platform/auth/auth.routes.js';
import { registerPlatformRoutes } from './platform/auth/platform.routes.js';
import type { Clock } from './platform/clock.js';
import type { AppConfig } from './platform/config.js';
import type { AppEnv } from './platform/http/context.js';
import { DiskImageStorage } from './platform/images/disk-storage.js';
import { registerDevImageRoutes } from './platform/images/dev-images.routes.js';
import { registerImageRoutes } from './platform/images/images.routes.js';
import type { ImageStorage } from './platform/images/image-storage.js';
import { notFound, onError } from './platform/http/errors.js';
import { noStore } from './platform/http/middlewares/no-store.js';
import { originGuard } from './platform/http/middlewares/origin-guard.js';
import { originSecret } from './platform/http/middlewares/origin-secret.js';
import { platformContext } from './platform/http/middlewares/platform-context.js';
import { requestId } from './platform/http/middlewares/request-id.js';
import { session } from './platform/http/middlewares/session.js';
import { storeOriginGuard } from './platform/http/middlewares/store-origin-guard.js';
import { tenantContext } from './platform/http/middlewares/tenant-context.js';
import { route } from './platform/http/route.js';
import { createLogger, type Logger } from './platform/log.js';
import { outboxTrigger, type WorkerTrigger } from './platform/outbox/trigger.js';

export interface AppDeps {
  clock: Clock;
  imageStorage: ImageStorage;
  workerTrigger: WorkerTrigger;
  config: AppConfig;
  /** Só os testes passam um, para capturar o log. */
  logger?: Logger;
}

export function createApp(deps: AppDeps): Hono<AppEnv> {
  const logger = deps.logger ?? createLogger();
  const app = new Hono<AppEnv>().basePath('/api');

  app.use(async (c, next) => {
    c.set('clock', deps.clock);
    c.set('imageStorage', deps.imageStorage);
    c.set('workerTrigger', deps.workerTrigger);
    c.set('config', deps.config);
    c.set('logger', logger);
    await next();
  });
  // A ordem dos middlewares por prefixo é a da tabela de 7.5.
  app.use(originSecret, requestId, outboxTrigger);
  app.use('/auth/*', noStore);
  app.use('/staff/*', noStore);
  app.use('/auth/login', originGuard);
  app.use('/auth/logout', originGuard);
  app.use('/auth/invite/*', originGuard);
  app.use('/auth/tenant', originGuard, session);
  app.use('/auth/me', originGuard, session);
  app.use('/staff/*', originGuard, session, tenantContext);
  app.use('/platform/*', noStore, originGuard, session, platformContext);
  app.use('/public/stores/by-host/:host/orders', noStore, storeOriginGuard);
  app.use('/public/stores/by-host/:host/orders/track', noStore);
  app.use('/public/stores/by-host/:host/coupons/check', noStore, storeOriginGuard);
  app.onError(onError);
  app.notFound(notFound);

  route(app, { method: 'get', path: '/health', public: true }, {}, (c) => c.json({ status: 'ok' }));

  registerAuthRoutes(app);
  registerPlatformRoutes(app);
  registerPlatformAdminRoutes(app);
  registerUnitsRoutes(app);
  registerUnitOperationRoutes(app);
  registerPizzaCatalogRoutes(app);
  registerProductCatalogRoutes(app);
  registerMenuRoutes(app);
  registerCatalogAvailabilityRoutes(app);
  registerAppearanceRoutes(app);
  registerCouponsRoutes(app);
  registerUnitsPublicRoutes(app);
  registerPizzaCatalogPublicRoutes(app);
  registerProductCatalogPublicRoutes(app);
  registerMenuPublicRoutes(app);
  registerOrdersPublicRoutes(app);
  registerCouponsPublicRoutes(app);
  registerOrdersStaffRoutes(app);
  registerImageRoutes(app);
  // Só em dev, teste e e2e: no Lambda o adaptador é o S3.
  if (deps.imageStorage instanceof DiskImageStorage) {
    registerDevImageRoutes(app, deps.imageStorage);
  }

  return app;
}

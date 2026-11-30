// HTTP do admin do catálogo (spec 001, 6.2): contrato, permissão e chamada do service.
import {
  CreatePizzaSizeInput,
  CreatePriceTierInput,
  PutPizzaSettingsInput,
  SizeIdParams,
  TierIdParams,
  UpdatePizzaSizeInput,
  UpdatePriceTierInput,
} from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  createSize,
  createTier,
  getSettings,
  getStaffCatalog,
  putSettings,
  updateSize,
  updateTier,
} from './pizza-catalog.service.js';

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

export function registerPizzaCatalogRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/staff/pizza/catalog', permission: 'catalog.read' },
    {},
    async (c) => c.json(await getStaffCatalog(serviceContext(c))),
  );

  route(
    app,
    { method: 'get', path: '/staff/pizza/settings', permission: 'catalog.read' },
    {},
    async (c) => c.json(await getSettings(serviceContext(c))),
  );

  route(
    app,
    { method: 'put', path: '/staff/pizza/settings', permission: 'catalog.manage' },
    { body: PutPizzaSettingsInput },
    async (c, { body }) => c.json(await putSettings(serviceContext(c), body)),
  );

  route(
    app,
    { method: 'post', path: '/staff/pizza/sizes', permission: 'catalog.manage' },
    { body: CreatePizzaSizeInput },
    async (c, { body }) => c.json(await createSize(serviceContext(c), body), 201),
  );

  route(
    app,
    { method: 'patch', path: '/staff/pizza/sizes/:sizeId', permission: 'catalog.manage' },
    { params: SizeIdParams, body: UpdatePizzaSizeInput },
    async (c, { params, body }) => c.json(await updateSize(serviceContext(c), params.sizeId, body)),
  );

  route(
    app,
    { method: 'post', path: '/staff/pizza/tiers', permission: 'catalog.manage' },
    { body: CreatePriceTierInput },
    async (c, { body }) => c.json(await createTier(serviceContext(c), body), 201),
  );

  route(
    app,
    { method: 'patch', path: '/staff/pizza/tiers/:tierId', permission: 'catalog.manage' },
    { params: TierIdParams, body: UpdatePriceTierInput },
    async (c, { params, body }) => c.json(await updateTier(serviceContext(c), params.tierId, body)),
  );
}

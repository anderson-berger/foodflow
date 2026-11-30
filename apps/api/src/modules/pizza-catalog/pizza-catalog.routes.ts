// HTTP do admin do catálogo (spec 001, 6.2): contrato, permissão e chamada do service.
import { PutPizzaSettingsInput } from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { getSettings, getStaffCatalog, putSettings } from './pizza-catalog.service.js';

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
}

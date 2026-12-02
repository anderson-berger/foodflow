// HTTP do esgotado e das configurações do catálogo (spec 004, 9.3): contrato, permissão e chamada.
import { PutCatalogSettingsInput, SetAvailabilityInput } from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  getCatalogSettings,
  putCatalogSettings,
  setAvailability,
} from './catalog-availability.service.js';

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

export function registerCatalogAvailabilityRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    {
      method: 'put',
      path: '/staff/catalog/availability',
      permission: 'catalog.toggle_availability',
    },
    { body: SetAvailabilityInput },
    async (c, { body }) => c.json(await setAvailability(serviceContext(c), body)),
  );

  route(
    app,
    { method: 'get', path: '/staff/catalog/settings', permission: 'catalog.read' },
    {},
    async (c) => c.json(await getCatalogSettings(serviceContext(c))),
  );

  route(
    app,
    { method: 'put', path: '/staff/catalog/settings', permission: 'catalog.manage' },
    { body: PutCatalogSettingsInput },
    async (c, { body }) => c.json(await putCatalogSettings(serviceContext(c), body)),
  );
}

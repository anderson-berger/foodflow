// HTTP de Unidades (spec 000, 10.3): contrato, permissão e chamada do service. Nenhuma regra aqui.
import { CreateUnitInput, UnitIdParams, UpdateUnitInput } from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  closeUnit,
  createUnit,
  getUnit,
  listUnits,
  openUnit,
  updateUnit,
} from './units.service.js';

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

export function registerUnitsRoutes(app: Hono<AppEnv>): void {
  route(app, { method: 'get', path: '/staff/units', permission: 'units.read' }, {}, async (c) =>
    c.json({ items: await listUnits(serviceContext(c)) }),
  );

  route(
    app,
    { method: 'post', path: '/staff/units', permission: 'units.create' },
    { body: CreateUnitInput },
    async (c, { body }) => c.json(await createUnit(serviceContext(c), body), 201),
  );

  route(
    app,
    { method: 'get', path: '/staff/units/:unitId', permission: 'units.read' },
    { params: UnitIdParams },
    async (c, { params }) => c.json(await getUnit(serviceContext(c), params.unitId)),
  );

  route(
    app,
    { method: 'patch', path: '/staff/units/:unitId', permission: 'units.update' },
    { params: UnitIdParams, body: UpdateUnitInput },
    async (c, { params, body }) => c.json(await updateUnit(serviceContext(c), params.unitId, body)),
  );

  route(
    app,
    { method: 'post', path: '/staff/units/:unitId/open', permission: 'units.toggle_open' },
    { params: UnitIdParams },
    async (c, { params }) => c.json(await openUnit(serviceContext(c), params.unitId)),
  );

  route(
    app,
    { method: 'post', path: '/staff/units/:unitId/close', permission: 'units.toggle_open' },
    { params: UnitIdParams },
    async (c, { params }) => c.json(await closeUnit(serviceContext(c), params.unitId)),
  );
}

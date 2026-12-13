// HTTP do funcionamento da unidade (spec 005, 9.1): contrato, permissão e chamada do service.
import {
  CreateNeighborhoodInput,
  NeighborhoodIdParams,
  OfficialNeighborhoodsQuery,
  PixPreviewInput,
  PutUnitSettingsInput,
  PutUnitShiftsInput,
  ReorderInput,
  UnitIdParams,
  UpdateNeighborhoodInput,
} from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  createNeighborhood,
  getUnitOperation,
  listOfficialNeighborhoods,
  pixPreview,
  putUnitSettings,
  putUnitShifts,
  reorderNeighborhoods,
  updateNeighborhood,
} from './units.operation.service.js';

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

const geoDeps = (c: Context<AppEnv>) => ({ fetch: c.get('fetch'), clock: c.get('clock') });

const BASE = '/staff/units/:unitId';

export function registerUnitOperationRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: `${BASE}/operation`, permission: 'units.read' },
    { params: UnitIdParams },
    async (c, { params }) => c.json(await getUnitOperation(serviceContext(c), params.unitId)),
  );

  route(
    app,
    { method: 'put', path: `${BASE}/shifts`, permission: 'units.update' },
    { params: UnitIdParams, body: PutUnitShiftsInput },
    async (c, { params, body }) =>
      c.json(await putUnitShifts(serviceContext(c), params.unitId, body)),
  );

  route(
    app,
    { method: 'put', path: `${BASE}/settings`, permission: 'units.update' },
    { params: UnitIdParams, body: PutUnitSettingsInput },
    async (c, { params, body }) =>
      c.json(await putUnitSettings(serviceContext(c), params.unitId, body)),
  );

  route(
    app,
    { method: 'post', path: `${BASE}/neighborhoods`, permission: 'units.update' },
    { params: UnitIdParams, body: CreateNeighborhoodInput },
    async (c, { params, body }) =>
      c.json(await createNeighborhood(serviceContext(c), params.unitId, body, geoDeps(c)), 201),
  );

  route(
    app,
    { method: 'get', path: `${BASE}/neighborhoods/official`, permission: 'units.read' },
    { params: UnitIdParams, query: OfficialNeighborhoodsQuery },
    async (c, { params, query }) =>
      c.json(
        await listOfficialNeighborhoods(serviceContext(c), params.unitId, query.city, geoDeps(c)),
      ),
  );

  // Antes do PATCH com :neighborhoodId, por clareza: "order" não é um id.
  route(
    app,
    { method: 'put', path: `${BASE}/neighborhoods/order`, permission: 'units.update' },
    { params: UnitIdParams, body: ReorderInput },
    async (c, { params, body }) =>
      c.json(await reorderNeighborhoods(serviceContext(c), params.unitId, body.ids)),
  );

  route(
    app,
    {
      method: 'patch',
      path: `${BASE}/neighborhoods/:neighborhoodId`,
      permission: 'units.update',
    },
    { params: NeighborhoodIdParams, body: UpdateNeighborhoodInput },
    async (c, { params, body }) =>
      c.json(
        await updateNeighborhood(serviceContext(c), params.unitId, params.neighborhoodId, body),
      ),
  );

  route(
    app,
    { method: 'post', path: `${BASE}/pix-preview`, permission: 'units.update' },
    { params: UnitIdParams, body: PixPreviewInput },
    async (c, { params, body }) =>
      c.json(await pixPreview(serviceContext(c), params.unitId, body.amountCents)),
  );
}

// HTTP do admin do catálogo (spec 001, 6.2): contrato, permissão e chamada do service.
import {
  ConfirmImageInput,
  CreateOptionGroupInput,
  CreateOptionItemInput,
  CreatePizzaFlavorInput,
  CreatePizzaSizeInput,
  CreatePriceTierInput,
  FlavorIdParams,
  GroupIdParams,
  ItemIdParams,
  PutPizzaSettingsInput,
  SizeIdParams,
  TierIdParams,
  UpdateOptionGroupInput,
  UpdateOptionItemInput,
  UpdatePizzaFlavorInput,
  UpdatePizzaSizeInput,
  UpdatePriceTierInput,
} from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  createFlavor,
  createGroup,
  createItem,
  createSize,
  createTier,
  getSettings,
  getStaffCatalog,
  putFlavorPhoto,
  putSettings,
  removeFlavorPhoto,
  updateFlavor,
  updateGroup,
  updateItem,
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

  route(
    app,
    { method: 'post', path: '/staff/pizza/flavors', permission: 'catalog.manage' },
    { body: CreatePizzaFlavorInput },
    async (c, { body }) => c.json(await createFlavor(serviceContext(c), body), 201),
  );

  route(
    app,
    { method: 'patch', path: '/staff/pizza/flavors/:flavorId', permission: 'catalog.manage' },
    { params: FlavorIdParams, body: UpdatePizzaFlavorInput },
    async (c, { params, body }) =>
      c.json(await updateFlavor(serviceContext(c), params.flavorId, body)),
  );

  route(
    app,
    { method: 'put', path: '/staff/pizza/flavors/:flavorId/photo', permission: 'catalog.manage' },
    { params: FlavorIdParams, body: ConfirmImageInput },
    async (c, { params, body }) =>
      c.json(
        await putFlavorPhoto(serviceContext(c), c.get('imageStorage'), params.flavorId, body.key),
      ),
  );

  route(
    app,
    {
      method: 'delete',
      path: '/staff/pizza/flavors/:flavorId/photo',
      permission: 'catalog.manage',
    },
    { params: FlavorIdParams },
    async (c, { params }) => c.json(await removeFlavorPhoto(serviceContext(c), params.flavorId)),
  );

  route(
    app,
    { method: 'post', path: '/staff/pizza/option-groups', permission: 'catalog.manage' },
    { body: CreateOptionGroupInput },
    async (c, { body }) => c.json(await createGroup(serviceContext(c), body), 201),
  );

  route(
    app,
    { method: 'patch', path: '/staff/pizza/option-groups/:groupId', permission: 'catalog.manage' },
    { params: GroupIdParams, body: UpdateOptionGroupInput },
    async (c, { params, body }) =>
      c.json(await updateGroup(serviceContext(c), params.groupId, body)),
  );

  route(
    app,
    {
      method: 'post',
      path: '/staff/pizza/option-groups/:groupId/items',
      permission: 'catalog.manage',
    },
    { params: GroupIdParams, body: CreateOptionItemInput },
    async (c, { params, body }) =>
      c.json(await createItem(serviceContext(c), params.groupId, body), 201),
  );

  route(
    app,
    { method: 'patch', path: '/staff/pizza/option-items/:itemId', permission: 'catalog.manage' },
    { params: ItemIdParams, body: UpdateOptionItemInput },
    async (c, { params, body }) => c.json(await updateItem(serviceContext(c), params.itemId, body)),
  );
}

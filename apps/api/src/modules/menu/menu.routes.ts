// HTTP do admin do cardápio unificado (spec 013, seção 7): contrato, permissão e chamada do service.
import {
  CategoryIdParams,
  CreateCategoryInput,
  CreateGridInput,
  CreateIngredientInput,
  CreateSizeInput,
  CreateTierInput,
  GridIdParams,
  IngredientIdParams,
  ReorderInput,
  SizeIdParams,
  TierIdParams,
  UpdateCategoryInput,
  UpdateGridInput,
  UpdateIngredientInput,
  UpdateSizeInput,
  UpdateTierInput,
} from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  createCategory,
  createGrid,
  createIngredient,
  createSize,
  createTier,
  deleteIngredient,
  getStaffMenu,
  reorderCategories,
  reorderGrids,
  reorderSizes,
  reorderTiers,
  updateCategory,
  updateGrid,
  updateIngredient,
  updateSize,
  updateTier,
} from './menu.service.js';

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

const READ = 'catalog.read';
const MANAGE = 'catalog.manage';

export function registerMenuRoutes(app: Hono<AppEnv>): void {
  route(app, { method: 'get', path: '/staff/menu', permission: READ }, {}, async (c) =>
    c.json(await getStaffMenu(serviceContext(c))),
  );

  // ── Grades ──
  route(
    app,
    { method: 'post', path: '/staff/menu/grids', permission: MANAGE },
    { body: CreateGridInput },
    async (c, { body }) => c.json(await createGrid(serviceContext(c), body), 201),
  );
  // As rotas de ordem vêm antes das de :id, para "order" não ser lido como id.
  route(
    app,
    { method: 'put', path: '/staff/menu/grids/order', permission: MANAGE },
    { body: ReorderInput },
    async (c, { body }) => c.json(await reorderGrids(serviceContext(c), body.ids)),
  );
  route(
    app,
    { method: 'patch', path: '/staff/menu/grids/:gridId', permission: MANAGE },
    { params: GridIdParams, body: UpdateGridInput },
    async (c, { params, body }) => c.json(await updateGrid(serviceContext(c), params.gridId, body)),
  );

  // ── Tamanhos ──
  route(
    app,
    { method: 'post', path: '/staff/menu/sizes', permission: MANAGE },
    { body: CreateSizeInput },
    async (c, { body }) => c.json(await createSize(serviceContext(c), body), 201),
  );
  route(
    app,
    { method: 'patch', path: '/staff/menu/sizes/:sizeId', permission: MANAGE },
    { params: SizeIdParams, body: UpdateSizeInput },
    async (c, { params, body }) => c.json(await updateSize(serviceContext(c), params.sizeId, body)),
  );
  route(
    app,
    { method: 'put', path: '/staff/menu/grids/:gridId/sizes/order', permission: MANAGE },
    { params: GridIdParams, body: ReorderInput },
    async (c, { params, body }) =>
      c.json(await reorderSizes(serviceContext(c), params.gridId, body.ids)),
  );

  // ── Faixas ──
  route(
    app,
    { method: 'post', path: '/staff/menu/tiers', permission: MANAGE },
    { body: CreateTierInput },
    async (c, { body }) => c.json(await createTier(serviceContext(c), body), 201),
  );
  route(
    app,
    { method: 'patch', path: '/staff/menu/tiers/:tierId', permission: MANAGE },
    { params: TierIdParams, body: UpdateTierInput },
    async (c, { params, body }) => c.json(await updateTier(serviceContext(c), params.tierId, body)),
  );
  route(
    app,
    { method: 'put', path: '/staff/menu/grids/:gridId/tiers/order', permission: MANAGE },
    { params: GridIdParams, body: ReorderInput },
    async (c, { params, body }) =>
      c.json(await reorderTiers(serviceContext(c), params.gridId, body.ids)),
  );

  // ── Categorias ──
  route(
    app,
    { method: 'post', path: '/staff/menu/categories', permission: MANAGE },
    { body: CreateCategoryInput },
    async (c, { body }) => c.json(await createCategory(serviceContext(c), body), 201),
  );
  route(
    app,
    { method: 'put', path: '/staff/menu/categories/order', permission: MANAGE },
    { body: ReorderInput },
    async (c, { body }) => c.json(await reorderCategories(serviceContext(c), body.ids)),
  );
  route(
    app,
    { method: 'patch', path: '/staff/menu/categories/:categoryId', permission: MANAGE },
    { params: CategoryIdParams, body: UpdateCategoryInput },
    async (c, { params, body }) =>
      c.json(await updateCategory(serviceContext(c), params.categoryId, body)),
  );

  // ── Ingredientes ──
  route(
    app,
    { method: 'post', path: '/staff/menu/ingredients', permission: MANAGE },
    { body: CreateIngredientInput },
    async (c, { body }) => c.json(await createIngredient(serviceContext(c), body), 201),
  );
  route(
    app,
    { method: 'patch', path: '/staff/menu/ingredients/:ingredientId', permission: MANAGE },
    { params: IngredientIdParams, body: UpdateIngredientInput },
    async (c, { params, body }) =>
      c.json(await updateIngredient(serviceContext(c), params.ingredientId, body)),
  );
  route(
    app,
    { method: 'delete', path: '/staff/menu/ingredients/:ingredientId', permission: MANAGE },
    { params: IngredientIdParams },
    async (c, { params }) => {
      await deleteIngredient(serviceContext(c), params.ingredientId);
      return c.body(null, 204);
    },
  );
}

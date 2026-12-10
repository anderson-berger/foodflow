// HTTP do admin do cardápio: matriz papel × rota, ordem e forma do GET (spec 013, seção 7).
import { ROLE_PERMISSIONS, ROLES, StaffMenu, type Permission } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { errorOf, seededMenuSetup, staffMenuOf } from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

interface Endpoint {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  permission: Permission;
  success: number;
  body?: (menu: StaffMenu) => unknown;
}

// As ordens vêm antes das criações: um id novo na lista faria o PUT dar order_mismatch.
const ENDPOINTS: Endpoint[] = [
  { method: 'GET', path: '/staff/menu', permission: 'catalog.read', success: 200 },
  {
    method: 'PUT',
    path: '/staff/menu/grids/order',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ ids: menu.grids.map((g) => g.id) }),
  },
  {
    method: 'PUT',
    path: '/staff/menu/grids/:gridId/sizes/order',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ ids: menu.grids[0]!.sizes.map((s) => s.id).reverse() }),
  },
  {
    method: 'PUT',
    path: '/staff/menu/grids/:gridId/tiers/order',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ ids: menu.tiers.map((t) => t.id).reverse() }),
  },
  {
    method: 'PUT',
    path: '/staff/menu/categories/order',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ ids: menu.categories.map((c) => c.id).reverse() }),
  },
  {
    method: 'PUT',
    path: '/staff/menu/option-groups/order',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ ids: menu.optionGroups.map((g) => g.id).reverse() }),
  },
  {
    method: 'PUT',
    path: '/staff/menu/option-groups/:groupId/items/order',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ ids: menu.optionGroups[0]!.items.map((i) => i.id) }),
  },
  {
    method: 'POST',
    path: '/staff/menu/grids',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Calzone' }),
  },
  {
    method: 'PATCH',
    path: '/staff/menu/grids/:gridId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Pizzas' }),
  },
  {
    method: 'POST',
    path: '/staff/menu/sizes',
    permission: 'catalog.manage',
    success: 201,
    body: (menu) => ({ gridId: menu.grids[0]!.id, name: 'Gigante', maxParts: 4 }),
  },
  {
    method: 'PATCH',
    path: '/staff/menu/sizes/:sizeId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, maxParts: 3 }),
  },
  {
    method: 'POST',
    path: '/staff/menu/tiers',
    permission: 'catalog.manage',
    success: 201,
    body: (menu) => ({
      gridId: menu.grids[0]!.id,
      name: 'Especial',
      prices: menu.grids[0]!.sizes.map((s) => ({ sizeId: s.id, priceCents: 6000 })),
    }),
  },
  {
    method: 'PATCH',
    path: '/staff/menu/tiers/:tierId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Nova' }),
  },
  {
    method: 'POST',
    path: '/staff/menu/categories',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Doces' }),
  },
  {
    method: 'PATCH',
    path: '/staff/menu/categories/:categoryId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, active: false }),
  },
  {
    method: 'POST',
    path: '/staff/menu/ingredients',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Ovo' }),
  },
  {
    method: 'PATCH',
    path: '/staff/menu/ingredients/:ingredientId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Presunto' }),
  },
  {
    method: 'DELETE',
    path: '/staff/menu/ingredients/:ingredientId',
    permission: 'catalog.manage',
    success: 204,
  },
  {
    method: 'PUT',
    path: '/staff/menu/products/:productId/variants/order',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ ids: menu.products[1]!.variants.map((v) => v.id).reverse() }),
  },
  {
    method: 'POST',
    path: '/staff/menu/products',
    permission: 'catalog.manage',
    success: 201,
    body: (menu) => ({
      categoryId: menu.categories[0]!.id,
      name: 'Portuguesa',
      tierId: menu.tiers[0]!.id,
    }),
  },
  {
    method: 'PATCH',
    path: '/staff/menu/products/:productId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, featured: true }),
  },
  {
    method: 'PUT',
    path: '/staff/menu/products/:productId/ingredients',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ ingredientIds: menu.ingredients.slice(1).map((i) => i.id) }),
  },
  {
    // 404, e não 200: a chave temporária não existe no storage. A matriz confere a permissão
    // (403 para quem não tem), não o envio, que menu.photos.test.ts cobre.
    method: 'PUT',
    path: '/staff/menu/products/:productId/photo',
    permission: 'catalog.manage',
    success: 404,
    body: () => ({ key: 't/x/incoming/y.webp' }),
  },
  {
    method: 'DELETE',
    path: '/staff/menu/products/:productId/photo',
    permission: 'catalog.manage',
    success: 200,
  },
  {
    method: 'POST',
    path: '/staff/menu/products/:productId/variants',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Garrafa', priceCents: 900 }),
  },
  {
    method: 'PATCH',
    path: '/staff/menu/variants/:variantId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Latinha' }),
  },
  {
    method: 'POST',
    path: '/staff/menu/option-groups',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Molhos', minSelect: 0, maxSelect: 2 }),
  },
  {
    method: 'PATCH',
    path: '/staff/menu/option-groups/:groupId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Bordas' }),
  },
  {
    method: 'POST',
    path: '/staff/menu/option-groups/:groupId/items',
    permission: 'catalog.manage',
    success: 201,
    body: (menu) => ({
      name: 'Cheddar',
      prices: menu.grids[0]!.sizes.map((s) => ({ sizeId: s.id, priceCents: 900 })),
    }),
  },
  {
    method: 'PATCH',
    path: '/staff/menu/option-items/:itemId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Catupiry cremoso' }),
  },
  {
    method: 'PUT',
    path: '/staff/menu/categories/:categoryId/option-groups',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ groupIds: [menu.optionGroups[0]!.id] }),
  },
  {
    method: 'PUT',
    path: '/staff/menu/products/:productId/option-groups',
    permission: 'catalog.manage',
    success: 200,
    body: (menu) => ({ groupIds: [menu.optionGroups[0]!.id] }),
  },
  {
    // 409, e não 201: o cardápio de teste não está vazio. O 201 está em menu.starter.test.ts.
    method: 'POST',
    path: '/staff/menu/starter/pizzeria',
    permission: 'catalog.manage',
    success: 409,
  },
];

/** As rotas de variação usam o produto com variações (o 2º); as outras, o 1º. */
const urlOf = (path: string, menu: StaffMenu) =>
  path
    .replace(':productId', menu.products[path.includes('/variants') ? 1 : 0]!.id)
    .replace(':gridId', menu.grids[0]!.id)
    .replace(':sizeId', menu.grids[0]!.sizes[0]!.id)
    .replace(':tierId', menu.tiers[0]!.id)
    .replace(':categoryId', menu.categories[0]!.id)
    .replace(':ingredientId', menu.ingredients[0]!.id)
    .replace(':groupId', menu.optionGroups[0]!.id)
    .replace(':itemId', menu.optionGroups[0]!.items[0]!.id)
    .replace(':variantId', menu.products[1]!.variants[0]!.id);

describe('matriz papel × rota', () => {
  it('a matriz cobre todas as rotas de /staff/menu', () => {
    authApp();
    const registered = registeredRoutes
      .filter((r) => r.path.startsWith('/staff/menu'))
      .map((r) => `${r.method.toUpperCase()} ${r.path}`);
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
  });

  it.each(ROLES)('%s', async (role) => {
    const { send, menu } = await seededMenuSetup(role);

    for (const { method, path, permission, success, body } of ENDPOINTS) {
      const res = await send(method, urlOf(path, menu), body?.(menu));
      const allowed = ROLE_PERMISSIONS[role].includes(permission);
      const endpoint = `${method} ${path}`;
      expect({ endpoint, status: res.status }).toEqual({
        endpoint,
        status: allowed ? success : 403,
      });
    }
  });

  it('sem cookie → 401', async () => {
    const res = await authApp().request('/staff/menu');
    expect(res.status).toBe(401);
  });
});

describe('GET /staff/menu', () => {
  it('traz tudo, na ordem, sem cache, só com os campos do contrato', async () => {
    const { send, menu } = await seededMenuSetup();
    const res = await send('GET', '/staff/menu');
    const raw = (await res.json()) as StaffMenu;

    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(StaffMenu.parse(raw)).toEqual(menu);
    expect(Object.keys(raw).sort()).toEqual([
      'categories',
      'grids',
      'ingredients',
      'optionGroups',
      'products',
      'tiers',
    ]);
    expect(menu.grids[0]!.sizes.map((s) => s.name)).toEqual(['Tam 0', 'Tam 1']);
    expect(menu.tiers.map((t) => t.name)).toEqual(['Tradicional', 'Premium']);
    expect(menu.categories.map((c) => c.name)).toEqual(['Salgadas', 'Bebidas']);
    expect(menu.ingredients.map((i) => i.name)).toEqual(['Bacon', 'Catupiry']);
    expect(menu.tiers[1]!.prices.map((p) => p.sizeId)).toEqual(
      menu.grids[0]!.sizes.map((s) => s.id),
    );
  });

  it('as faixas seguem a ordem da grade, depois a delas', async () => {
    const s = await seededMenuSetup();
    const second = await s.createGrid('Calzone'); // sort 1
    const size = await s.createSize(second.id, 'Único');
    await s.createTier(second.id, 'Única', [{ sizeId: size.id, priceCents: 1000 }]);
    const first = s.menu.grids[0]!;
    const reorder = await s.send('PUT', '/staff/menu/grids/order', { ids: [second.id, first.id] });
    expect(reorder.status).toBe(200);

    const menu = await staffMenuOf(s.send);

    expect(menu.grids.map((g) => g.name)).toEqual(['Calzone', 'Pizza']);
    expect(menu.tiers.map((t) => t.name)).toEqual(['Única', 'Tradicional', 'Premium']);
  });
});

describe('ordem', () => {
  it('reordena categorias, tamanhos e faixas, e a lista sai na ordem nova', async () => {
    const { send, menu } = await seededMenuSetup();
    const grid = menu.grids[0]!;

    const categories = await send('PUT', '/staff/menu/categories/order', {
      ids: menu.categories.map((c) => c.id).reverse(),
    });
    const sizes = await send('PUT', `/staff/menu/grids/${grid.id}/sizes/order`, {
      ids: grid.sizes.map((s) => s.id).reverse(),
    });
    const tiers = await send('PUT', `/staff/menu/grids/${grid.id}/tiers/order`, {
      ids: menu.tiers.map((t) => t.id).reverse(),
    });

    const names = async (res: Response) =>
      ((await res.json()) as { name: string }[]).map((e) => e.name);
    expect(await names(categories)).toEqual(['Bebidas', 'Salgadas']);
    expect(await names(sizes)).toEqual(['Tam 1', 'Tam 0']);
    expect(await names(tiers)).toEqual(['Premium', 'Tradicional']);
    const after = await staffMenuOf(send);
    expect(after.categories.map((c) => c.name)).toEqual(['Bebidas', 'Salgadas']);
    expect(after.grids[0]!.sizes.map((s) => s.name)).toEqual(['Tam 1', 'Tam 0']);
  });

  it.each(['falta', 'sobra', 'repetido', 'de outro'])(
    'lista com id %s é recusada',
    async (kind) => {
      const { send, menu } = await seededMenuSetup();
      const other = await seededMenuSetup();
      const ids = menu.categories.map((c) => c.id);
      const sent = {
        falta: ids.slice(1),
        sobra: [...ids, menu.grids[0]!.id],
        repetido: [ids[0]!, ids[0]!],
        'de outro': [ids[0]!, other.menu.categories[1]!.id],
      }[kind]!;

      const res = await send('PUT', '/staff/menu/categories/order', { ids: sent });

      const error = await errorOf(res);
      expect(error.status).toBe(kind === 'repetido' ? 400 : 422);
      expect(error.code).toBe(kind === 'repetido' ? 'validation_failed' : 'order_mismatch');
      expect((await staffMenuOf(send)).categories.map((c) => c.id)).toEqual(ids);
    },
  );

  it('reordenar tamanhos de grade inexistente → 404', async () => {
    const { send } = await seededMenuSetup();

    const res = await send(
      'PUT',
      '/staff/menu/grids/3f1f6f5e-0000-4000-8000-000000000001/sizes/order',
      {
        ids: ['3f1f6f5e-0000-4000-8000-000000000002'],
      },
    );

    expect(res.status).toBe(404);
  });
});

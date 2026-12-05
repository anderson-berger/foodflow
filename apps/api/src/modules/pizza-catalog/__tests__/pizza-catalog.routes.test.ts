// HTTP do admin do catálogo (spec 001, 6.2 e 6.4; spec 000, seção 15: Z2).
import { ROLE_PERMISSIONS, ROLES, StaffPizzaCatalog, type Permission } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { DEMO_PIZZA_SEED } from '../index.js';
import { fullCatalogOf, pricesFor, staffSetup } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

interface Endpoint {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  /** A permissão da tabela 6.2; a matriz esperada sai dela e de ROLE_PERMISSIONS. */
  permission: Permission;
  success: number;
  /** Os ids saem do catálogo do tenant de cada papel. */
  body?: (catalog: StaffPizzaCatalog) => unknown;
}

const NEW_SETTINGS = {
  version: 0,
  pricingRule: 'average',
  fractionOptionPricing: 'full',
  allowMixedCategories: true,
};

const ENDPOINTS: Endpoint[] = [
  { method: 'GET', path: '/staff/pizza/catalog', permission: 'catalog.read', success: 200 },
  { method: 'GET', path: '/staff/pizza/settings', permission: 'catalog.read', success: 200 },
  {
    method: 'PUT',
    path: '/staff/pizza/settings',
    permission: 'catalog.manage',
    success: 200,
    body: () => NEW_SETTINGS,
  },
  {
    method: 'POST',
    path: '/staff/pizza/sizes',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Família', slices: 16, maxFlavors: 4 }),
  },
  {
    method: 'PATCH',
    path: '/staff/pizza/sizes/:sizeId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Broto' }),
  },
  {
    method: 'POST',
    path: '/staff/pizza/tiers',
    permission: 'catalog.manage',
    success: 201,
    body: (catalog) => ({ name: 'Premium', prices: pricesFor(catalog.sizes) }),
  },
  {
    method: 'PATCH',
    path: '/staff/pizza/tiers/:tierId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Clássica' }),
  },
  {
    method: 'POST',
    path: '/staff/pizza/flavors',
    permission: 'catalog.manage',
    success: 201,
    body: (catalog) => ({ name: 'Pepperoni', category: 'savory', tierId: catalog.tiers[0]!.id }),
  },
  {
    method: 'PATCH',
    path: '/staff/pizza/flavors/:flavorId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Toscana' }),
  },
  {
    // 404, e não 200: a chave temporária não existe no storage. A matriz confere a permissão
    // (403 para quem não tem), não o envio, que a catalogo/fotos-api cobre (F3).
    method: 'PUT',
    path: '/staff/pizza/flavors/:flavorId/photo',
    permission: 'catalog.manage',
    success: 404,
    body: () => ({ key: 't/x/incoming/y.webp' }),
  },
  {
    method: 'DELETE',
    path: '/staff/pizza/flavors/:flavorId/photo',
    permission: 'catalog.manage',
    success: 200,
  },
  {
    method: 'POST',
    path: '/staff/pizza/option-groups',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Molhos', minSelect: 0, maxSelect: 1 }),
  },
  {
    method: 'PATCH',
    path: '/staff/pizza/option-groups/:groupId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Bordas' }),
  },
  {
    method: 'POST',
    path: '/staff/pizza/option-groups/:groupId/items',
    permission: 'catalog.manage',
    success: 201,
    body: (catalog) => ({ name: 'Cebola', prices: pricesFor(catalog.sizes) }),
  },
  {
    method: 'PATCH',
    path: '/staff/pizza/option-items/:itemId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Sem borda' }),
  },
];

const urlOf = (path: string, catalog: StaffPizzaCatalog) =>
  path
    .replace(':sizeId', catalog.sizes[0]!.id)
    .replace(':tierId', catalog.tiers[0]!.id)
    .replace(':flavorId', catalog.flavors[0]!.id)
    .replace(':groupId', catalog.optionGroups[0]!.id)
    .replace(':itemId', catalog.optionGroups[0]!.items[0]!.id);

// O DEMO_PIZZA_SEED não grava settings: o PUT com version 0 vale em todo tenant novo.

describe('Z2. matriz papel × endpoint', () => {
  it('a matriz cobre todas as rotas de /staff/pizza', () => {
    authApp();
    const registered = registeredRoutes
      .filter((r) => r.path.startsWith('/staff/pizza'))
      .map((r) => `${r.method.toUpperCase()} ${r.path}`);
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
  });

  it.each(ROLES)('%s', async (role) => {
    const { send, tenantId } = await staffSetup(role);
    const catalog = await fullCatalogOf(tenantId);

    for (const { method, path, permission, success, body } of ENDPOINTS) {
      const res = await send(method, urlOf(path, catalog), body?.(catalog));
      const allowed = ROLE_PERMISSIONS[role].includes(permission);
      const endpoint = `${method} ${path}`;
      expect({ endpoint, status: res.status }).toEqual({
        endpoint,
        status: allowed ? success : 403,
      });
    }
  });
});

const keys = (list: object[]) => [...new Set(list.map((o) => Object.keys(o).sort().join(',')))];

async function getCatalog(send: Awaited<ReturnType<typeof staffSetup>>['send']) {
  const res = await send('GET', '/staff/pizza/catalog');
  expect(res.status).toBe(200);
  const raw: unknown = await res.json();
  return { res, raw: raw as StaffPizzaCatalog, catalog: StaffPizzaCatalog.parse(raw) };
}

describe('GET /staff/pizza/catalog', () => {
  it('traz o catálogo do seed, na ordem, sem cache', async () => {
    const { send } = await staffSetup();
    const { res, catalog } = await getCatalog(send);

    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(catalog.sizes.map((s) => s.name)).toEqual(DEMO_PIZZA_SEED.sizes.map((s) => s.name));
    expect(catalog.tiers.map((t) => t.name)).toEqual(['Tradicional', 'Especial', 'Doce']);
    expect(catalog.tiers.map((t) => t.prices.length)).toEqual([4, 4, 4]);
    expect(catalog.flavors.map((f) => f.name)).toEqual(DEMO_PIZZA_SEED.flavors.map((f) => f.name));
    expect(catalog.sizes).toHaveLength(4);
    expect(catalog.flavors).toHaveLength(8);
    expect(catalog.optionGroups.map((g) => g.name)).toEqual(['Borda', 'Adicionais']);
    expect(catalog.settings.version).toBe(0);
  });

  it('não tem nenhum campo fora do StaffPizzaCatalog', async () => {
    const { send } = await staffSetup();
    // Sem o parse do Zod, que descartaria um campo a mais.
    const { raw } = await getCatalog(send);
    const items = raw.optionGroups.flatMap((g) => g.items);
    const stamps = 'createdAt,updatedAt,version';
    const sorted = (fields: string) => [`${fields},${stamps}`.split(',').sort().join(',')];

    expect(keys([raw])).toEqual(['flavors,optionGroups,settings,sizes,tiers']);
    expect(keys([raw.settings])).toEqual(
      sorted('allowMixedCategories,fractionOptionPricing,pricingRule'),
    );
    expect(keys(raw.sizes)).toEqual(sorted('active,diameterCm,id,maxFlavors,name,slices,sort'));
    expect(keys(raw.tiers)).toEqual(sorted('id,name,prices,sort'));
    expect(keys(raw.tiers.flatMap((t) => t.prices))).toEqual(['priceCents,sizeId']);
    expect(keys(raw.flavors)).toEqual(
      sorted(
        'active,availability,category,color,description,featured,id,name,photoUrl,sort,tierId',
      ),
    );
    expect(keys(raw.optionGroups)).toEqual(
      sorted('active,allowPerFraction,id,items,maxSelect,minSelect,name,sort'),
    );
    expect(keys(items)).toEqual(sorted('active,availability,groupId,id,name,prices,sort'));
    expect(keys(items.flatMap((i) => i.prices))).toEqual(['priceCents,sizeId']);
  });

  it('inclui os inativos', async () => {
    const { send, tenantId } = await staffSetup();
    await withTenant({ tenantId, accountId: null }, async (tx) => {
      await tx
        .updateTable('pizzaFlavors')
        .set({ active: false })
        .where('tenantId', '=', tenantId)
        .where('name', '=', 'Margherita')
        .execute();
      await tx
        .updateTable('optionItems')
        .set({ active: false })
        .where('tenantId', '=', tenantId)
        .where('name', '=', 'Bacon')
        .execute();
    });

    const { catalog } = await getCatalog(send);

    expect(catalog.flavors.find((f) => f.name === 'Margherita')?.active).toBe(false);
    const items = catalog.optionGroups.flatMap((g) => g.items);
    expect(items.find((i) => i.name === 'Bacon')?.active).toBe(false);
  });

  it('sem catálogo: listas vazias e settings com version 0', async () => {
    const { send } = await staffSetup('owner', null);
    const { catalog } = await getCatalog(send);

    expect(catalog).toEqual({
      settings: {
        pricingRule: 'highest',
        fractionOptionPricing: 'full',
        allowMixedCategories: true,
        version: 0,
        createdAt: null,
        updatedAt: null,
      },
      sizes: [],
      tiers: [],
      flavors: [],
      optionGroups: [],
    });
  });
});

describe('sessão e origem', () => {
  it('sem sessão → 401', async () => {
    const app = authApp();
    const res = await app.request('/staff/pizza/catalog');
    expect(res.status).toBe(401);
  });

  it('PUT sem Origin → 403', async () => {
    const { app, cookie } = await staffSetup();
    const res = await app.request('/staff/pizza/settings', {
      method: 'PUT',
      cookie,
      body: NEW_SETTINGS,
      headers: { origin: undefined },
    });

    expect(res.status).toBe(403);
    await expect(errorCode(res)).resolves.toBe('forbidden');
  });
});

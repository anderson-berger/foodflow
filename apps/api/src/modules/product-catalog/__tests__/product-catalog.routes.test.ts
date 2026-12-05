// HTTP do admin de produtos (spec 004, 9.2 e 14.2: A8, R1 e R2; spec 000, seção 15: Z2).
import { ROLE_PERMISSIONS, ROLES, StaffProductCatalog, type Permission } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import {
  fullProductCatalogOf,
  productStaffSetup,
  staffCategoryOf,
  staffProductOf,
  type ProductSend,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

interface Endpoint {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  /** A permissão da tabela 9.2; a matriz esperada sai dela e de ROLE_PERMISSIONS. */
  permission: Permission;
  success: number;
  /** Os ids saem do catálogo do tenant de cada papel. */
  body?: (catalog: StaffProductCatalog) => unknown;
}

// As ordens vêm antes das criações: um id novo na lista faria o PUT dar order_mismatch.
const ENDPOINTS: Endpoint[] = [
  { method: 'GET', path: '/staff/products/catalog', permission: 'catalog.read', success: 200 },
  {
    method: 'PUT',
    path: '/staff/products/categories/order',
    permission: 'catalog.manage',
    success: 200,
    body: (catalog) => ({ ids: catalog.categories.map((c) => c.id).reverse() }),
  },
  {
    method: 'PUT',
    path: '/staff/products/categories/:categoryId/products/order',
    permission: 'catalog.manage',
    success: 200,
    body: (catalog) => ({
      ids: catalog.products
        .filter((p) => p.categoryId === staffCategoryOf(catalog, 'Refrigerantes').id)
        .map((p) => p.id)
        .reverse(),
    }),
  },
  {
    method: 'PUT',
    path: '/staff/products/products/:productId/variants/order',
    permission: 'catalog.manage',
    success: 200,
    body: (catalog) => ({
      ids: staffProductOf(catalog, 'Coca-Cola')
        .variants.map((v) => v.id)
        .reverse(),
    }),
  },
  {
    method: 'PUT',
    path: '/staff/products/option-groups/order',
    permission: 'catalog.manage',
    success: 200,
    body: (catalog) => ({ ids: catalog.optionGroups.map((g) => g.id).reverse() }),
  },
  {
    method: 'PUT',
    path: '/staff/products/option-groups/:groupId/items/order',
    permission: 'catalog.manage',
    success: 200,
    body: (catalog) => ({ ids: catalog.optionGroups[0]!.items.map((i) => i.id).reverse() }),
  },
  {
    method: 'POST',
    path: '/staff/products/option-groups',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Molhos', minSelect: 0, maxSelect: 2 }),
  },
  {
    method: 'PATCH',
    path: '/staff/products/option-groups/:groupId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Caldas' }),
  },
  {
    method: 'POST',
    path: '/staff/products/option-groups/:groupId/items',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Doce de leite', priceCents: 300 }),
  },
  {
    method: 'PATCH',
    path: '/staff/products/option-items/:itemId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Choc' }),
  },
  {
    method: 'PUT',
    path: '/staff/products/products/:productId/option-groups',
    permission: 'catalog.manage',
    success: 200,
    body: (catalog) => ({ groupIds: [catalog.optionGroups[0]!.id] }),
  },
  {
    method: 'POST',
    path: '/staff/products/categories',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: 'Cervejas' }),
  },
  {
    method: 'PATCH',
    path: '/staff/products/categories/:categoryId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Bebidas' }),
  },
  {
    method: 'POST',
    path: '/staff/products/products',
    permission: 'catalog.manage',
    success: 201,
    body: (catalog) => ({
      categoryId: catalog.categories[0]!.id,
      name: 'Suco',
      variants: [{ name: 'Copo', priceCents: 800 }],
    }),
  },
  {
    method: 'PATCH',
    path: '/staff/products/products/:productId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Coca Zero' }),
  },
  {
    // 404, e não 200: a chave temporária não existe no storage. A matriz confere a permissão
    // (403 para quem não tem), não o envio, que a catalogo/fotos-api cobre (F1).
    method: 'PUT',
    path: '/staff/products/products/:productId/photo',
    permission: 'catalog.manage',
    success: 404,
    body: () => ({ key: 't/x/incoming/y.webp' }),
  },
  {
    method: 'DELETE',
    path: '/staff/products/products/:productId/photo',
    permission: 'catalog.manage',
    success: 200,
  },
  {
    method: 'POST',
    path: '/staff/products/products/:productId/variants',
    permission: 'catalog.manage',
    success: 201,
    body: () => ({ name: '600 ml', priceCents: 900 }),
  },
  {
    method: 'PATCH',
    path: '/staff/products/variants/:variantId',
    permission: 'catalog.manage',
    success: 200,
    body: () => ({ version: 1, name: 'Latinha' }),
  },
];

const urlOf = (path: string, catalog: StaffProductCatalog) => {
  const coca = staffProductOf(catalog, 'Coca-Cola');
  return path
    .replace(':categoryId', staffCategoryOf(catalog, 'Refrigerantes').id)
    .replace(':productId', coca.id)
    .replace(':variantId', coca.variants[0]!.id)
    .replace(':groupId', catalog.optionGroups[0]!.id)
    .replace(':itemId', catalog.optionGroups[0]!.items[0]!.id);
};

describe('A8. matriz papel × rota', () => {
  it('a matriz cobre todas as rotas de /staff/products', () => {
    authApp();
    const registered = registeredRoutes
      .filter((r) => r.path.startsWith('/staff/products'))
      .map((r) => `${r.method.toUpperCase()} ${r.path}`);
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
  });

  it.each(ROLES)('%s', async (role) => {
    const { send, tenantId } = await productStaffSetup(role);
    const catalog = await fullProductCatalogOf(tenantId);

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

async function getCatalog(send: ProductSend) {
  const res = await send('GET', '/staff/products/catalog');
  expect(res.status).toBe(200);
  const raw: unknown = await res.json();
  return { res, raw: raw as StaffProductCatalog, catalog: StaffProductCatalog.parse(raw) };
}

describe('GET /staff/products/catalog', () => {
  it('traz o cardápio do seed, na ordem, sem cache', async () => {
    const { send } = await productStaffSetup();
    const { res, catalog } = await getCatalog(send);

    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(catalog.categories.map((c) => c.name)).toEqual(['Refrigerantes', 'Sobremesas']);
    expect(catalog.products.map((p) => p.name)).toEqual(['Coca-Cola', 'Guaraná', 'Pudim']);
    expect(catalog.optionGroups.map((g) => g.name)).toEqual(['Calda extra']);
    expect(catalog.optionGroups[0]!.items.map((i) => i.name)).toEqual(['Chocolate', 'Caramelo']);
    const pudim = staffProductOf(catalog, 'Pudim');
    expect(pudim.optionGroupIds).toEqual([catalog.optionGroups[0]!.id]);
    expect(pudim.availability).toEqual({ soldOut: false, until: null });
  });

  it('R2: não tem nenhum campo fora do StaffProductCatalog', async () => {
    const { send } = await productStaffSetup();
    // Sem o parse do Zod, que descartaria um campo a mais.
    const { raw } = await getCatalog(send);
    const variants = raw.products.flatMap((p) => p.variants);
    const items = raw.optionGroups.flatMap((g) => g.items);
    const stamps = 'createdAt,updatedAt,version';
    const sorted = (fields: string) => [`${fields},${stamps}`.split(',').sort().join(',')];

    expect(keys([raw])).toEqual(['categories,optionGroups,products']);
    expect(keys(raw.categories)).toEqual(sorted('active,id,name,sort'));
    expect(keys(raw.products)).toEqual(
      sorted(
        'active,availability,categoryId,description,featured,id,name,optionGroupIds,photoUrl,sort,variants',
      ),
    );
    expect(keys(variants)).toEqual(sorted('active,availability,id,name,priceCents,productId,sort'));
    expect(keys(raw.optionGroups)).toEqual(sorted('active,id,items,maxSelect,minSelect,name,sort'));
    expect(keys(items)).toEqual(sorted('active,availability,groupId,id,name,priceCents,sort'));
    expect(keys([...raw.products, ...variants, ...items].map((e) => e.availability))).toEqual([
      'soldOut,until',
    ]);
  });

  it('inclui os inativos', async () => {
    const { send, tenantId } = await productStaffSetup();
    const before = await fullProductCatalogOf(tenantId);
    const guarana = staffProductOf(before, 'Guaraná');
    const res = await send('PATCH', `/staff/products/products/${guarana.id}`, {
      version: guarana.version,
      active: false,
    });
    expect(res.status).toBe(200);

    const { catalog } = await getCatalog(send);

    expect(staffProductOf(catalog, 'Guaraná').active).toBe(false);
  });
});

describe('R1. sessão', () => {
  it('sem cookie → 401', async () => {
    const app = authApp();
    const res = await app.request('/staff/products/catalog');
    expect(res.status).toBe(401);
  });
});

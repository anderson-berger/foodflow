// Isolamento por tenant no admin de produtos (spec 004, 14.2: A21 e I1; spec 000, seção 15: Z3).
import { StaffProductCatalog } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { newId } from '../../../platform/ids.js';
import {
  fullProductCatalogOf,
  productStaffSetup,
  staffCategoryOf,
  staffProductOf,
  type ProductSend,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

/** Todo endpoint com :id. Rota nova sem entrada aqui faz o primeiro teste falhar. */
const BY_ID: {
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  /** O registro do catálogo que o :id aponta. */
  target: (catalog: StaffProductCatalog) => { id: string };
  body: object;
}[] = [
  {
    method: 'PATCH',
    path: '/staff/products/categories/:categoryId',
    target: (catalog) => staffCategoryOf(catalog, 'Refrigerantes'),
    body: { version: 1, name: 'Invadida' },
  },
  {
    method: 'PATCH',
    path: '/staff/products/products/:productId',
    target: (catalog) => staffProductOf(catalog, 'Coca-Cola'),
    body: { version: 1, name: 'Invadida' },
  },
  {
    // O 404 vem da checagem do produto, antes de qualquer leitura do storage.
    method: 'PUT',
    path: '/staff/products/products/:productId/photo',
    target: (catalog) => staffProductOf(catalog, 'Coca-Cola'),
    body: { key: 't/x/incoming/y.webp' },
  },
  {
    method: 'DELETE',
    path: '/staff/products/products/:productId/photo',
    target: (catalog) => staffProductOf(catalog, 'Coca-Cola'),
    body: {},
  },
  {
    method: 'PATCH',
    path: '/staff/products/variants/:variantId',
    target: (catalog) => staffProductOf(catalog, 'Coca-Cola').variants[0]!,
    body: { version: 1, name: 'Invadida' },
  },
  {
    method: 'PUT',
    path: '/staff/products/categories/:categoryId/products/order',
    target: (catalog) => staffCategoryOf(catalog, 'Refrigerantes'),
    body: { ids: [newId()] },
  },
  {
    method: 'POST',
    path: '/staff/products/products/:productId/variants',
    target: (catalog) => staffProductOf(catalog, 'Coca-Cola'),
    body: { name: 'Intrusa', priceCents: 100 },
  },
  {
    method: 'PUT',
    path: '/staff/products/products/:productId/variants/order',
    target: (catalog) => staffProductOf(catalog, 'Coca-Cola'),
    body: { ids: [newId()] },
  },
  {
    method: 'PATCH',
    path: '/staff/products/option-groups/:groupId',
    target: (catalog) => catalog.optionGroups[0]!,
    body: { version: 1, name: 'Invadida' },
  },
  {
    method: 'POST',
    path: '/staff/products/option-groups/:groupId/items',
    target: (catalog) => catalog.optionGroups[0]!,
    body: { name: 'Intrusa', priceCents: 100 },
  },
  {
    method: 'PUT',
    path: '/staff/products/option-groups/:groupId/items/order',
    target: (catalog) => catalog.optionGroups[0]!,
    body: { ids: [newId()] },
  },
  {
    method: 'PATCH',
    path: '/staff/products/option-items/:itemId',
    target: (catalog) => catalog.optionGroups[0]!.items[0]!,
    body: { version: 1, name: 'Invadida' },
  },
  {
    method: 'PUT',
    path: '/staff/products/products/:productId/option-groups',
    target: (catalog) => staffProductOf(catalog, 'Coca-Cola'),
    body: { groupIds: [] },
  },
];

const urlOf = (path: string, id: string) => path.replace(/:\w+/, id);

it('a tabela cobre todo endpoint com :id de /staff/products', () => {
  authApp();
  const registered = registeredRoutes
    .filter((r) => r.path.startsWith('/staff/products') && r.path.includes(':'))
    .map((r) => `${r.method.toUpperCase()} ${r.path}`);
  expect(BY_ID.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
});

const catalogOfStaff = async (send: ProductSend) =>
  StaffProductCatalog.parse(await (await send('GET', '/staff/products/catalog')).json());

/** Todo id que aparece no catálogo, o das referências também. */
function idsOf({ categories, products, optionGroups }: StaffProductCatalog): string[] {
  const variants = products.flatMap((product) => product.variants);
  const items = optionGroups.flatMap((group) => group.items);
  return [
    ...[...categories, ...products, ...variants, ...optionGroups, ...items].map((e) => e.id),
    ...products.map((product) => product.categoryId),
    ...products.flatMap((product) => product.optionGroupIds),
    ...variants.map((variant) => variant.productId),
    ...items.map((item) => item.groupId),
  ];
}

describe('outro tenant', () => {
  it('I1: o catálogo de A não traz nenhum id de B', async () => {
    const a = await productStaffSetup();
    const b = await productStaffSetup();

    const idsA = new Set(idsOf(await catalogOfStaff(a.send)));
    const idsB = idsOf(await catalogOfStaff(b.send));

    expect(idsB.length).toBeGreaterThan(0);
    expect(idsB.filter((id) => idsA.has(id))).toEqual([]);
  });

  it.each(BY_ID)(
    'A21: $method $path com id de B → 404, como um id que não existe, e B não muda',
    async ({ method, path, target, body }) => {
      const a = await productStaffSetup();
      const b = await productStaffSetup();
      const before = await fullProductCatalogOf(b.tenantId);
      const answer = async (id: string) => {
        const res = await a.send(method, urlOf(path, id), body);
        return { status: res.status, code: await errorCode(res) };
      };

      const foreign = await answer(target(before).id);

      expect(foreign).toEqual({ status: 404, code: 'not_found' });
      await expect(answer(newId())).resolves.toEqual(foreign);
      await expect(fullProductCatalogOf(b.tenantId)).resolves.toEqual(before);
    },
  );
});

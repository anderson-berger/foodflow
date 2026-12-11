// Isolamento por tenant no admin do cardápio (spec 013).
import type { StaffMenu } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { newId } from '../../../platform/ids.js';
import { fullMenuOf, seededMenuSetup } from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

/** Todo endpoint com :id. Rota nova sem entrada aqui faz o primeiro teste falhar. */
const BY_ID: {
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  target: (menu: StaffMenu) => { id: string };
  body: object;
}[] = [
  {
    method: 'PATCH',
    path: '/staff/menu/grids/:gridId',
    target: (menu) => menu.grids[0]!,
    body: { version: 1, name: 'Invadida' },
  },
  {
    method: 'PUT',
    path: '/staff/menu/grids/:gridId/sizes/order',
    target: (menu) => menu.grids[0]!,
    body: { ids: [newId()] },
  },
  {
    method: 'PUT',
    path: '/staff/menu/grids/:gridId/tiers/order',
    target: (menu) => menu.grids[0]!,
    body: { ids: [newId()] },
  },
  {
    method: 'PATCH',
    path: '/staff/menu/sizes/:sizeId',
    target: (menu) => menu.grids[0]!.sizes[0]!,
    body: { version: 1, name: 'Invadido' },
  },
  {
    method: 'PATCH',
    path: '/staff/menu/tiers/:tierId',
    target: (menu) => menu.tiers[0]!,
    body: { version: 1, name: 'Invadida' },
  },
  {
    method: 'PATCH',
    path: '/staff/menu/categories/:categoryId',
    target: (menu) => menu.categories[0]!,
    body: { version: 1, name: 'Invadida' },
  },
  {
    method: 'PATCH',
    path: '/staff/menu/ingredients/:ingredientId',
    target: (menu) => menu.ingredients[0]!,
    body: { version: 1, name: 'Invadido' },
  },
  {
    method: 'DELETE',
    path: '/staff/menu/ingredients/:ingredientId',
    target: (menu) => menu.ingredients[0]!,
    body: {},
  },
  {
    method: 'PATCH',
    path: '/staff/menu/products/:productId',
    target: (menu) => menu.products[0]!,
    body: { version: 1, name: 'Invadido' },
  },
  {
    method: 'PUT',
    path: '/staff/menu/products/:productId/ingredients',
    target: (menu) => menu.products[0]!,
    body: { ingredientIds: [] },
  },
  {
    method: 'PUT',
    path: '/staff/menu/products/:productId/photo',
    target: (menu) => menu.products[0]!,
    body: { key: 't/x/incoming/y.webp' },
  },
  {
    method: 'DELETE',
    path: '/staff/menu/products/:productId/photo',
    target: (menu) => menu.products[0]!,
    body: {},
  },
  {
    method: 'POST',
    path: '/staff/menu/products/:productId/variants',
    target: (menu) => menu.products[1]!,
    body: { name: 'Invadida', priceCents: 100 },
  },
  {
    method: 'PUT',
    path: '/staff/menu/products/:productId/variants/order',
    target: (menu) => menu.products[1]!,
    body: { ids: [newId()] },
  },
  {
    method: 'PATCH',
    path: '/staff/menu/option-groups/:groupId',
    target: (menu) => menu.optionGroups[0]!,
    body: { version: 1, name: 'Invadido' },
  },
  {
    method: 'POST',
    path: '/staff/menu/option-groups/:groupId/items',
    target: (menu) => menu.optionGroups[1]!,
    body: { name: 'Invadida', priceCents: 100 },
  },
  {
    method: 'PUT',
    path: '/staff/menu/option-groups/:groupId/items/order',
    target: (menu) => menu.optionGroups[0]!,
    body: { ids: [newId()] },
  },
  {
    method: 'PATCH',
    path: '/staff/menu/option-items/:itemId',
    target: (menu) => menu.optionGroups[0]!.items[0]!,
    body: { version: 1, name: 'Invadida' },
  },
  {
    method: 'PUT',
    path: '/staff/menu/categories/:categoryId/option-groups',
    target: (menu) => menu.categories[0]!,
    body: { groupIds: [] },
  },
  {
    method: 'PUT',
    path: '/staff/menu/products/:productId/option-groups',
    target: (menu) => menu.products[0]!,
    body: { groupIds: [] },
  },
  {
    method: 'PATCH',
    path: '/staff/menu/variants/:variantId',
    target: (menu) => menu.products[1]!.variants[0]!,
    body: { version: 1, name: 'Invadida' },
  },
];

const urlOf = (path: string, id: string) => path.replace(/:\w+/, id);

/** Todo id que aparece no cardápio, o das referências também. */
function idsOf({
  grids,
  tiers,
  categories,
  ingredients,
  products,
  optionGroups,
}: StaffMenu): string[] {
  const sizes = grids.flatMap((grid) => grid.sizes);
  return [
    ...[...grids, ...sizes, ...tiers, ...categories, ...ingredients, ...products].map((e) => e.id),
    ...products.flatMap((product) => product.variants.map((variant) => variant.id)),
    ...products.map((product) => product.categoryId),
    ...products.flatMap((product) => (product.tierId ? [product.tierId] : [])),
    ...products.flatMap((product) => product.ingredientIds),
    ...optionGroups.map((group) => group.id),
    ...optionGroups.flatMap((group) => group.items.map((item) => item.id)),
    ...optionGroups.flatMap((group) => (group.gridId ? [group.gridId] : [])),
    ...optionGroups.flatMap((group) =>
      group.items.flatMap((item) => item.prices.map((price) => price.sizeId)),
    ),
    ...categories.flatMap((category) => category.optionGroupIds),
    ...products.flatMap((product) => product.optionGroupIds),
    ...sizes.map((size) => size.gridId),
    ...tiers.map((tier) => tier.gridId),
    ...tiers.flatMap((tier) => tier.prices.map((price) => price.sizeId)),
    ...categories.flatMap((category) => (category.gridId ? [category.gridId] : [])),
  ];
}

it('a tabela cobre todo endpoint com :id de /staff/menu', () => {
  authApp();
  const registered = registeredRoutes
    .filter((r) => r.path.startsWith('/staff/menu') && r.path.includes(':'))
    .map((r) => `${r.method.toUpperCase()} ${r.path}`);
  expect(BY_ID.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
});

describe('outro tenant', () => {
  it('o cardápio de A não traz nenhum id de B', async () => {
    const a = await seededMenuSetup();
    const b = await seededMenuSetup();

    const idsA = new Set(idsOf(a.menu));
    const idsB = idsOf(b.menu);

    expect(idsB.length).toBeGreaterThan(0);
    expect(idsB.filter((id) => idsA.has(id))).toEqual([]);
  });

  it.each(BY_ID)(
    '$method $path com id de B → 404, como um id que não existe, e B não muda',
    async ({ method, path, target, body }) => {
      const a = await seededMenuSetup();
      const b = await seededMenuSetup();
      const answer = async (id: string) => {
        const res = await a.send(method, urlOf(path, id), body);
        return { status: res.status, code: await errorCode(res) };
      };

      const foreign = await answer(target(b.menu).id);

      expect(foreign).toEqual({ status: 404, code: 'not_found' });
      await expect(answer(newId())).resolves.toEqual(foreign);
      await expect(fullMenuOf(b.tenantId)).resolves.toEqual(b.menu);
    },
  );

  it('grade, tamanho e categoria de B nos corpos de A → 422 e nada gravado', async () => {
    const a = await seededMenuSetup();
    const b = await seededMenuSetup();
    const foreignGrid = b.menu.grids[0]!;
    const before = await fullMenuOf(a.tenantId);

    const responses = await Promise.all([
      a.send('POST', '/staff/menu/sizes', { gridId: foreignGrid.id, name: 'X', maxParts: 1 }),
      a.send('POST', '/staff/menu/categories', { name: 'X', gridId: foreignGrid.id }),
      a.send('POST', '/staff/menu/tiers', {
        gridId: a.menu.grids[0]!.id,
        name: 'X',
        prices: foreignGrid.sizes.map((s) => ({ sizeId: s.id, priceCents: 1 })),
      }),
    ]);

    expect(responses.map((r) => r.status)).toEqual([422, 422, 422]);
    await expect(fullMenuOf(a.tenantId)).resolves.toEqual(before);
  });

  it('grade, grupo e variação de B nos corpos de A → 422 e nada gravado', async () => {
    const a = await seededMenuSetup();
    const b = await seededMenuSetup();
    const before = await fullMenuOf(a.tenantId);
    const group = (code: string) => ({ status: 422, code });

    const answers = [
      await a.send('POST', '/staff/menu/option-groups', {
        name: 'X',
        minSelect: 0,
        maxSelect: 1,
        gridId: b.menu.grids[0]!.id,
      }),
      await a.send('PUT', `/staff/menu/categories/${a.menu.categories[0]!.id}/option-groups`, {
        groupIds: [b.menu.optionGroups[0]!.id],
      }),
      await a.send('PUT', `/staff/menu/products/${a.menu.products[0]!.id}/option-groups`, {
        groupIds: [b.menu.optionGroups[0]!.id],
      }),
      await a.send('POST', `/staff/menu/option-groups/${a.menu.optionGroups[1]!.id}/items`, {
        variantId: b.menu.products[1]!.variants[0]!.id,
        priceCents: 0,
      }),
    ];

    expect(
      await Promise.all(
        answers.map(async (res) => ({ status: res.status, code: await errorCode(res) })),
      ),
    ).toEqual([
      group('grid_not_found'),
      group('option_group_not_found'),
      group('option_group_not_found'),
      group('variant_not_found'),
    ]);
    await expect(fullMenuOf(a.tenantId)).resolves.toEqual(before);
  });
});

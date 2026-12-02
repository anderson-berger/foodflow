// Isolamento por tenant nas rotas públicas de produtos (spec 004, 14.2: A7 e A7b).
import type { PublicProductCatalog } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { catalogOf, errorOf, optionOf, postQuote, productOf, productStore } from './fixtures.js';

const allIds = (catalog: PublicProductCatalog) => [
  ...catalog.categories.flatMap((c) => [
    c.id,
    ...c.products.flatMap((p) => [p.id, ...p.variants.map((v) => v.id)]),
  ]),
  ...catalog.optionGroups.flatMap((g) => [g.id, ...g.items.map((i) => i.id)]),
];

async function twoStores() {
  const a = await productStore();
  const b = await productStore();
  return { a, b, catalogA: await catalogOf(a.host), catalogB: await catalogOf(b.host) };
}

describe('isolamento', () => {
  it('A7: cotar um produto do tenant B pelo host do A → 422 product_not_found', async () => {
    const { a, catalogB } = await twoStores();
    const pudim = productOf(catalogB, 'Pudim');

    const res = await postQuote(a.host, {
      productId: pudim.id,
      variantId: pudim.variants[0]!.id,
      options: [{ itemId: optionOf(catalogB, 'Chocolate').id }],
      quantity: 1,
    });

    await expect(errorOf(res)).resolves.toMatchObject({ status: 422, code: 'product_not_found' });
  });

  it('A7b: o catálogo de A não tem nenhum id de B', async () => {
    const { catalogA, catalogB } = await twoStores();
    const ofB = new Set(allIds(catalogB));

    // 2 categorias + 3 produtos + 5 variações + 1 grupo + 2 opções.
    expect(allIds(catalogA)).toHaveLength(2 + 3 + 5 + 1 + 2);
    expect(allIds(catalogA).filter((id) => ofB.has(id))).toEqual([]);
  });
});

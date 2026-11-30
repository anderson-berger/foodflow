// Isolamento por tenant nas rotas públicas de pizza (spec 001, 7.2: Q3).
import type { PizzaItemInput, PublicPizzaCatalog } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { loadActiveCatalog } from '../pizza-catalog.repository.js';
import { catalogOf, errorOf, orderOf, pizzaStore, postQuote } from './fixtures.js';

const allIds = (catalog: PublicPizzaCatalog) => [
  ...catalog.sizes.map((s) => s.id),
  ...catalog.tiers.map((t) => t.id),
  ...catalog.flavors.map((f) => f.id),
  ...catalog.optionGroups.flatMap((g) => [g.id, ...g.items.map((i) => i.id)]),
];

async function twoStores() {
  const a = await pizzaStore();
  const b = await pizzaStore();
  return {
    a,
    b,
    catalogA: await catalogOf(a.host),
    catalogB: await catalogOf(b.host),
  };
}

describe('isolamento', () => {
  it('o catálogo de A não tem nenhum id de B', async () => {
    const { catalogA, catalogB } = await twoStores();
    const ofB = new Set(allIds(catalogB));

    expect(allIds(catalogA)).toHaveLength(4 + 3 + 8 + 2 + 5);
    expect(allIds(catalogA).filter((id) => ofB.has(id))).toEqual([]);
  });

  it('o repositório não devolve nada de outro tenant', async () => {
    const { a, catalogB } = await twoStores();

    const rows = await withTenant({ tenantId: a.tenant.id, accountId: null }, loadActiveCatalog);
    const tenantIds = [
      ...rows.sizes,
      ...rows.tiers,
      ...rows.flavors,
      ...rows.optionGroups,
      ...rows.optionItems,
    ].map((row) => row.tenantId);

    expect(new Set(tenantIds)).toEqual(new Set([a.tenant.id]));
    expect(rows.tierPrices).toHaveLength(catalogB.tiers.length * catalogB.sizes.length);
  });

  type Swap = (order: PizzaItemInput, id: string) => PizzaItemInput;

  it.each<[string, (catalog: PublicPizzaCatalog) => string, Swap]>([
    [
      'sabor (Q3)',
      (c) => c.flavors[0]!.id,
      (order, flavorId) => ({ ...order, fractions: [{ position: 0, flavorId }] }),
    ],
    ['tamanho', (c) => c.sizes[1]!.id, (order, sizeId) => ({ ...order, sizeId })],
    [
      'opção',
      (c) => c.optionGroups[0]!.items[0]!.id,
      (order, itemId) => ({ ...order, options: [{ itemId }] }),
    ],
  ])('%s de B no host de A responde como um id que não existe', async (_name, pick, swap) => {
    const { a, catalogA, catalogB } = await twoStores();
    // A resposta ecoa o id enviado: é a única diferença permitida.
    const answer = async (id: string) => {
      const res = await postQuote(a.host, swap(orderOf(catalogA), id));
      return JSON.stringify(await errorOf(res)).replaceAll(id, '<id>');
    };

    const foreign = await answer(pick(catalogB));

    expect(JSON.parse(foreign)).toMatchObject({ status: 422 });
    expect(foreign).toBe(await answer(newId()));
  });
});

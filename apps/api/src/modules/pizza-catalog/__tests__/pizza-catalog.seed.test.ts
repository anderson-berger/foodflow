// Gravação do catálogo e seed de demonstração (spec 001, 7.1; tarefa 001/T04).
import { describe, expect, it } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { withTenant, type TenantTx } from '../../../platform/db/with-tenant.js';
import { DEMO_PIZZA_SEED, seedPizzaCatalog, type PizzaCatalogSeed } from '../index.js';

const TABLES = [
  'pizzaSizes',
  'priceTiers',
  'priceTierPrices',
  'pizzaFlavors',
  'optionGroups',
  'optionItems',
  'optionItemPrices',
  'pizzaSettings',
] as const;

const EMPTY = Object.fromEntries(TABLES.map((table) => [table, 0]));

const inTenant = <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) =>
  withTenant({ tenantId, accountId: null }, fn);

/** Sem filtro por tenant: quem isola é o RLS. */
const rowCounts = (tenantId: string) =>
  inTenant(tenantId, async (tx) => {
    const counts: Record<string, number> = {};
    for (const table of TABLES) {
      counts[table] = (await tx.selectFrom(table).select('tenantId').execute()).length;
    }
    return counts;
  });

async function seeded(data: PizzaCatalogSeed = DEMO_PIZZA_SEED) {
  const { id } = await createTenant();
  await inTenant(id, (tx) => seedPizzaCatalog(tx, data));
  return id;
}

describe('seedPizzaCatalog', () => {
  it('grava o cardápio da 7.1, sem linha de configurações', async () => {
    await expect(rowCounts(await seeded())).resolves.toEqual({
      pizzaSizes: 4,
      priceTiers: 3,
      priceTierPrices: 12,
      pizzaFlavors: 8,
      optionGroups: 2,
      optionItems: 5,
      optionItemPrices: 20,
      pizzaSettings: 0,
    });
  });

  it('grava o sort na ordem da 7.1 e a cor de cada sabor', async () => {
    const tenantId = await seeded();
    const { flavors, items } = await inTenant(tenantId, async (tx) => ({
      flavors: await tx
        .selectFrom('pizzaFlavors')
        .select(['name', 'sort', 'color'])
        .orderBy('sort')
        .execute(),
      items: await tx
        .selectFrom('optionItems')
        .innerJoin('optionGroups', 'optionGroups.id', 'optionItems.groupId')
        .select(['optionGroups.name as group', 'optionItems.name', 'optionItems.sort'])
        .orderBy('optionGroups.sort')
        .orderBy('optionItems.sort')
        .execute(),
    }));

    expect(flavors.map((f) => [f.sort, f.name, f.color])).toEqual([
      [0, 'Calabresa', '#b45309'],
      [1, 'Margherita', '#dc2626'],
      [2, 'Portuguesa', '#65a30d'],
      [3, 'Frango com catupiry', '#f59e0b'],
      [4, 'Quatro queijos', '#ca8a04'],
      [5, 'Parma e rúcula', '#a3195b'],
      [6, 'Chocolate com morango', '#78350f'],
      [7, 'Romeu e Julieta', '#be123c'],
    ]);
    expect(items.map((i) => [i.group, i.sort, i.name])).toEqual([
      ['Borda', 0, 'Sem borda recheada'],
      ['Borda', 1, 'Catupiry'],
      ['Borda', 2, 'Cheddar'],
      ['Adicionais', 0, 'Bacon'],
      ['Adicionais', 1, 'Azeitona preta'],
    ]);
  });

  it('com só a regra de preço, os outros campos ficam no padrão', async () => {
    const tenantId = await seeded({ ...DEMO_PIZZA_SEED, settings: { pricingRule: 'average' } });
    const rows = await inTenant(tenantId, (tx) =>
      tx
        .selectFrom('pizzaSettings')
        .select(['pricingRule', 'fractionOptionPricing', 'allowMixedCategories'])
        .execute(),
    );
    expect(rows).toEqual([
      { pricingRule: 'average', fractionOptionPricing: 'full', allowMixedCategories: true },
    ]);
  });

  it('outro tenant não vê nada', async () => {
    await seeded({ ...DEMO_PIZZA_SEED, settings: { pricingRule: 'average' } });
    const other = await createTenant();
    await expect(rowCounts(other.id)).resolves.toEqual(EMPTY);
  });

  it('uma faixa que não existe lança erro e nada é gravado', async () => {
    const { id } = await createTenant();
    const broken: PizzaCatalogSeed = {
      ...DEMO_PIZZA_SEED,
      flavors: [{ name: 'Atum', category: 'savory', tier: 'Premium' }],
    };
    await expect(inTenant(id, (tx) => seedPizzaCatalog(tx, broken))).rejects.toThrow('Premium');
    await expect(rowCounts(id)).resolves.toEqual(EMPTY);
  });
});

describe('DEMO_PIZZA_SEED', () => {
  const activeSizes = DEMO_PIZZA_SEED.sizes.filter((s) => s.active !== false).map((s) => s.name);
  const priced = [
    ...DEMO_PIZZA_SEED.tiers,
    ...DEMO_PIZZA_SEED.optionGroups.flatMap((group) => group.items),
  ];

  it.each(priced.map((entry) => [entry.name, entry.prices] as const))(
    '%s tem preço em todo tamanho ativo',
    (_name, prices) => {
      expect(Object.keys(prices).sort()).toEqual([...activeSizes].sort());
    },
  );
});

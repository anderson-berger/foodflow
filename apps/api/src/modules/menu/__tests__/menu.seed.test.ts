// O seed do cardápio novo (cardapio/api-publica): grava uma vez e não duplica.
import { describe, expect, it } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { DEMO_MENU_SEED, seedMenu } from '../index.js';
import { inTenant, menuOf, menuStore } from './fixtures.public.js';

const TABLES = [
  'menuSizeGrids',
  'menuSizes',
  'menuTiers',
  'menuTierPrices',
  'menuCategories',
  'menuProducts',
  'menuProductPrices',
  'menuVariants',
  'menuIngredients',
  'menuProductIngredients',
  'menuOptionGroups',
  'menuOptionItems',
  'menuOptionItemPrices',
  'menuOptionGroupLinks',
] as const;

/** Sem filtro por tenant: quem isola é o RLS. */
const rowCounts = (tenantId: string) =>
  inTenant(tenantId, async (tx) => {
    const counts: Record<string, number> = {};
    for (const table of TABLES) {
      counts[table] = (await tx.selectFrom(table).select('tenantId').execute()).length;
    }
    return counts;
  });

describe('seedMenu', () => {
  it('grava na primeira vez e devolve false na segunda, sem duplicar', async () => {
    const { id } = await createTenant();

    await expect(inTenant(id, (tx) => seedMenu(tx, DEMO_MENU_SEED))).resolves.toBe(true);
    const first = await rowCounts(id);
    expect(first).toMatchObject({
      menuSizeGrids: 1,
      menuSizes: 4,
      menuTiers: 3,
      menuTierPrices: 12,
      menuCategories: 5,
      menuProducts: 12,
      menuProductPrices: 8, // Calabresa e Margherita, 4 tamanhos cada
      menuVariants: 6,
      menuOptionGroups: 4,
      menuOptionItems: 9,
      menuOptionItemPrices: 20,
    });

    await expect(inTenant(id, (tx) => seedMenu(tx, DEMO_MENU_SEED))).resolves.toBe(false);
    await expect(rowCounts(id)).resolves.toEqual(first);
  });

  it('o cardápio público traz a grade Pizza, as categorias e o combo', async () => {
    const { host } = await menuStore();

    const menu = await menuOf(host);

    expect(
      menu.grids.map((g) => [g.name, g.partLabelPlural, g.sizes.map((s) => s.maxParts)]),
    ).toEqual([['Pizza', 'sabores', [1, 2, 3, 4]]]);
    expect(menu.categories.map((c) => [c.name, c.products.length])).toEqual([
      ['Pizzas salgadas', 6],
      ['Pizzas doces', 2],
      ['Refrigerantes', 2],
      ['Sobremesas', 1],
      ['Combos', 1],
    ]);
    const salty = menu.categories[0]!;
    expect(salty.products[0]).toMatchObject({
      name: 'Calabresa',
      featured: true,
      ingredients: ['Calabresa', 'Cebola roxa', 'Orégano'],
    });
    expect(salty.optionGroupIds).toEqual(menu.categories[1]!.optionGroupIds);
    expect(menu.optionGroups.map((g) => g.name)).toEqual([
      'Borda',
      'Adicionais',
      'Calda extra',
      'Escolha a bebida',
    ]);
    expect(menu.optionGroups.find((g) => g.name === 'Adicionais')).toMatchObject({
      minSelect: 0,
      maxSelect: 3,
      allowPerPart: true,
    });
  });

  it('um tenant não grava no outro', async () => {
    const a = await menuStore();
    const b = await menuStore(null);

    await expect(rowCounts(b.tenant.id)).resolves.toMatchObject({ menuCategories: 0 });
    expect(a.tenant.id).not.toBe(b.tenant.id);
  });
});

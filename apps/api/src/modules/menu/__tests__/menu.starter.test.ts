// Modelo de pizzaria (spec 013, decisão 174, C8 na parte da API).
import { describe, expect, it, vi } from 'vitest';
import { errorOf, menuStaffSetup, staffMenuOf } from './fixtures.js';
import { MenuQuote } from '@foodflow/contracts';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { PIZZERIA_STARTER } from '../menu.starter.js';
import { menuOf, postQuote, productOf, sizedItem } from './fixtures.public.js';
import { fullMenuOf } from './fixtures.js';
import type { StaffMenu } from '@foodflow/contracts';

vi.setConfig({ testTimeout: 30_000 });

const URL = '/staff/menu/starter/pizzeria';

describe('modelo de pizzaria', () => {
  it('num cardápio vazio, cria a grade, as categorias, a borda e os ingredientes', async () => {
    const s = await menuStaffSetup();

    const res = await s.send('POST', URL);

    expect(res.status).toBe(201);
    const menu = (await res.json()) as StaffMenu;
    expect(menu).toEqual(await fullMenuOf(s.tenantId));
    expect(menu.grids).toHaveLength(1);
    expect(menu.grids[0]).toMatchObject({
      name: 'Pizza',
      partLabel: 'sabor',
      partLabelPlural: 'sabores',
      pricingRule: 'highest',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
    });
    expect(
      menu.grids[0]!.sizes.map((x) => [x.name, x.diameterCm, x.slices, x.maxParts, x.active]),
    ).toEqual([
      ['Broto', 25, 4, 1, true],
      ['Média', 30, 6, 2, true],
      ['Grande', 35, 8, 3, true],
    ]);
    expect(menu.categories.map((c) => [c.name, c.gridId])).toEqual([
      ['Pizzas salgadas', menu.grids[0]!.id],
      ['Pizzas doces', menu.grids[0]!.id],
    ]);
    expect(menu.tiers).toEqual([]);
    expect(menu.products).toEqual([]);
    expect(menu.optionGroups).toHaveLength(1);
    const borda = menu.optionGroups[0]!;
    expect(borda).toMatchObject({
      name: 'Borda',
      minSelect: 0,
      maxSelect: 1,
      gridId: menu.grids[0]!.id,
      allowPerPart: false,
    });
    expect(borda.items.map((i) => [i.name, i.prices.map((p) => p.priceCents)])).toEqual([
      ['Catupiry', [800, 1000, 1200]],
      ['Cheddar', [800, 1000, 1200]],
      ['Chocolate', [800, 1000, 1200]],
    ]);
    expect(menu.categories.map((c) => c.optionGroupIds)).toEqual([[borda.id], [borda.id]]);
    expect(menu.ingredients.map((i) => i.name).sort()).toEqual(
      [...PIZZERIA_STARTER.ingredients].sort(),
    );
    expect(menu.ingredients).toHaveLength(34);
  });

  it('de novo → 409 menu_not_empty, e nada muda', async () => {
    const s = await menuStaffSetup();
    await s.send('POST', URL);
    const before = await fullMenuOf(s.tenantId);

    const res = await s.send('POST', URL);

    expect(await errorOf(res)).toMatchObject({ status: 409, code: 'menu_not_empty' });
    await expect(fullMenuOf(s.tenantId)).resolves.toEqual(before);
  });

  it('com uma categoria qualquer já criada → 409; com uma grade → 409', async () => {
    const withCategory = await menuStaffSetup();
    await withCategory.createCategory('Bebidas');
    const withGrid = await menuStaffSetup();
    await withGrid.createGrid();

    const a = await withCategory.send('POST', URL);
    const b = await withGrid.send('POST', URL);

    expect((await errorOf(a)).code).toBe('menu_not_empty');
    expect((await errorOf(b)).code).toBe('menu_not_empty');
    expect((await staffMenuOf(withCategory.send)).grids).toEqual([]);
  });

  it('ingrediente que o dono já tinha não é repetido', async () => {
    const s = await menuStaffSetup();
    await s.createIngredient('mussarela');

    const res = await s.send('POST', URL);

    expect(res.status).toBe(201);
    const names = ((await res.json()) as StaffMenu).ingredients.map((i) => i.name);
    expect(names.filter((n) => n.toLowerCase() === 'mussarela')).toEqual(['mussarela']);
    expect(names).toHaveLength(34);
  });

  it('depois do modelo, criar um sabor com preço próprio funciona', async () => {
    const s = await menuStaffSetup();
    const menu = (await (await s.send('POST', URL)).json()) as StaffMenu;
    const grid = menu.grids[0]!;

    const product = await s.createProduct({
      categoryId: menu.categories[0]!.id,
      name: 'Calabresa',
      prices: grid.sizes.map((size) => ({ sizeId: size.id, priceCents: 4000 })),
      ingredientIds: menu.ingredients.filter((i) => i.name === 'Calabresa').map((i) => i.id),
    });

    expect(product.prices).toHaveLength(3);
    expect(product.ingredientIds).toHaveLength(1);
  });

  it('C8: depois do preço do dono, a loja já lê o sabor e cota a Média pelo preço digitado', async () => {
    const s = await menuStaffSetup();
    const menu = (await (await s.send('POST', URL)).json()) as StaffMenu;
    const host = `modelo-${s.tenantId}.loja.localhost`;
    await tenantDomainsRepo.insert({ host, tenantId: s.tenantId, kind: 'platform' });
    const prices = [3500, 4200, 5100];
    await s.createProduct({
      categoryId: menu.categories[0]!.id,
      name: 'Calabresa',
      prices: menu.grids[0]!.sizes.map((size, i) => ({ sizeId: size.id, priceCents: prices[i] })),
    });

    const publicMenu = await menuOf(host);

    const salgadas = publicMenu.categories.find((c) => c.name === 'Pizzas salgadas')!;
    expect(salgadas.products.map((p) => p.name)).toEqual(['Calabresa']);
    expect(productOf(publicMenu, 'Calabresa').prices.map((p) => p.priceCents)).toEqual(prices);
    const res = await postQuote(host, sizedItem(publicMenu, 'Média', ['Calabresa']));
    expect(res.status).toBe(200);
    expect(MenuQuote.parse(await res.json())).toMatchObject({
      baseCents: 4200,
      unitPriceCents: 4200,
      totalCents: 4200,
    });
  });

  it('só quem tem catalog.manage: atendente → 403', async () => {
    const s = await menuStaffSetup('attendant');

    const res = await s.send('POST', URL);

    expect(res.status).toBe(403);
  });
});

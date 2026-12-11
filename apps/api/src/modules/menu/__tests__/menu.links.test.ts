// Ligações, combo e C4 do admin (spec 013, 4.5 e decisão 173).
import type { MenuCategory, MenuProduct, StaffMenu } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { newId } from '../../../platform/ids.js';
import { activateSize, errorOf, menuStaffSetup, staffMenuOf } from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

const mismatch = { status: 422, code: 'option_group_grid_mismatch' };
const nesting = { status: 422, code: 'combo_nesting_not_allowed' };

const rejected = async (res: Response) => {
  const { status, code } = await errorOf(res);
  return { status, code };
};

/**
 * Uma grade com um tamanho ativo; categorias Salgadas (grade) e Bebidas e Lanches (sem grade);
 * Calabresa (grade), Coca-Cola e X-Burger (variações); Borda (de grade) e Extras (sem grade).
 */
async function linkStore() {
  const s = await menuStaffSetup();
  const grid = await s.createGrid();
  const size = await activateSize(s.send, await s.createSize(grid.id, 'Média'));
  const tier = await s.createTier(grid.id, 'Tradicional', [{ sizeId: size.id, priceCents: 4000 }]);
  const salgadas = await s.createCategory('Salgadas', grid.id);
  const bebidas = await s.createCategory('Bebidas');
  const lanches = await s.createCategory('Lanches');
  const calabresa = await s.createProduct({
    categoryId: salgadas.id,
    name: 'Calabresa',
    tierId: tier.id,
  });
  const coca = await s.createProduct({
    categoryId: bebidas.id,
    name: 'Coca-Cola',
    variants: [{ name: '350 ml', priceCents: 600 }],
  });
  const burger = await s.createProduct({
    categoryId: lanches.id,
    name: 'X-Burger',
    variants: [{ name: 'Único', priceCents: 2500 }],
  });
  const borda = await s.createOptionGroup({
    name: 'Borda',
    minSelect: 0,
    maxSelect: 1,
    gridId: grid.id,
  });
  const extras = await s.createOptionGroup({ name: 'Extras', minSelect: 0, maxSelect: 3 });
  const combos = await s.createOptionGroup({ name: 'Combo', minSelect: 0, maxSelect: 1 });
  const linkCategory = (category: MenuCategory, groupIds: string[]) =>
    s.send('PUT', `/staff/menu/categories/${category.id}/option-groups`, { groupIds });
  const linkProduct = (product: MenuProduct, groupIds: string[]) =>
    s.send('PUT', `/staff/menu/products/${product.id}/option-groups`, { groupIds });
  const addCombo = (groupId: string, product: MenuProduct) =>
    s.send('POST', `/staff/menu/option-groups/${groupId}/items`, {
      variantId: product.variants[0]!.id,
      priceCents: 0,
    });
  return {
    ...s,
    grid,
    size,
    salgadas,
    bebidas,
    lanches,
    calabresa,
    coca,
    burger,
    borda,
    extras,
    combos,
    linkCategory,
    linkProduct,
    addCombo,
  };
}

const find = <T extends { id: string }>(list: T[], id: string) => list.find((e) => e.id === id)!;

describe('ligações (C4)', () => {
  it('grupo de grade em categoria e produto da mesma grade: ok, na ordem enviada', async () => {
    const s = await linkStore();
    const other = await s.createOptionGroup({
      name: 'Cobertura',
      minSelect: 0,
      maxSelect: 1,
      gridId: s.grid.id,
    });

    const category = await s.linkCategory(s.salgadas, [other.id, s.borda.id]);
    const product = await s.linkProduct(s.calabresa, [s.borda.id, other.id]);

    expect(category.status).toBe(200);
    expect(((await category.json()) as MenuCategory).optionGroupIds).toEqual([
      other.id,
      s.borda.id,
    ]);
    expect(((await product.json()) as MenuProduct).optionGroupIds).toEqual([s.borda.id, other.id]);
    const menu: StaffMenu = await staffMenuOf(s.send);
    expect(find(menu.categories, s.salgadas.id).optionGroupIds).toEqual([other.id, s.borda.id]);
    expect(find(menu.products, s.calabresa.id).optionGroupIds).toEqual([s.borda.id, other.id]);
  });

  it('grupo de grade em categoria sem grade e em produto sem grade → option_group_grid_mismatch', async () => {
    const s = await linkStore();

    const category = await s.linkCategory(s.bebidas, [s.borda.id]);
    const product = await s.linkProduct(s.coca, [s.borda.id]);

    expect(await rejected(category)).toEqual(mismatch);
    expect(await rejected(product)).toEqual(mismatch);
  });

  it('grupo de grade de outra grade → option_group_grid_mismatch', async () => {
    const s = await linkStore();
    const calzone = await s.createGrid('Calzone');
    const foreign = await s.createOptionGroup({
      name: 'Recheio',
      minSelect: 0,
      maxSelect: 1,
      gridId: calzone.id,
    });

    expect(await rejected(await s.linkCategory(s.salgadas, [foreign.id]))).toEqual(mismatch);
    expect(await rejected(await s.linkProduct(s.calabresa, [foreign.id]))).toEqual(mismatch);
  });

  it('grupo sem grade liga em qualquer categoria ou produto', async () => {
    const s = await linkStore();

    const answers = [
      await s.linkCategory(s.salgadas, [s.extras.id]),
      await s.linkCategory(s.bebidas, [s.extras.id]),
      await s.linkProduct(s.calabresa, [s.extras.id]),
      await s.linkProduct(s.coca, [s.extras.id]),
    ];

    expect(answers.map((res) => res.status)).toEqual([200, 200, 200, 200]);
  });

  it('grupo com combo em produto de grade e em categoria de grade → option_group_grid_mismatch', async () => {
    const s = await linkStore();
    expect((await s.addCombo(s.combos.id, s.coca)).status).toBe(201);

    expect(await rejected(await s.linkProduct(s.calabresa, [s.combos.id]))).toEqual(mismatch);
    expect(await rejected(await s.linkCategory(s.salgadas, [s.combos.id]))).toEqual(mismatch);
    expect((await s.linkProduct(s.burger, [s.combos.id])).status).toBe(200);
    expect((await s.linkCategory(s.lanches, [s.combos.id])).status).toBe(200);
  });

  it('criar combo num grupo já ligado a algo de grade → option_group_grid_mismatch', async () => {
    const s = await linkStore();
    await s.linkCategory(s.salgadas, [s.extras.id]);

    const res = await s.addCombo(s.extras.id, s.coca);

    expect(await rejected(res)).toEqual(mismatch);
  });

  it('lista vazia desliga tudo; ligar de novo troca a ordem', async () => {
    const s = await linkStore();
    await s.linkProduct(s.coca, [s.extras.id, s.combos.id]);

    const swapped = await s.linkProduct(s.coca, [s.combos.id, s.extras.id]);
    const cleared = await s.linkProduct(s.coca, []);

    expect(((await swapped.json()) as MenuProduct).optionGroupIds).toEqual([
      s.combos.id,
      s.extras.id,
    ]);
    expect(((await cleared.json()) as MenuProduct).optionGroupIds).toEqual([]);
  });

  it('grupo que não existe → option_group_not_found; repetido → 400; destino que não existe → 404', async () => {
    const s = await linkStore();

    const unknown = await s.linkCategory(s.salgadas, [newId()]);
    const repeated = await s.linkProduct(s.coca, [s.extras.id, s.extras.id]);
    const noCategory = await s.send('PUT', `/staff/menu/categories/${newId()}/option-groups`, {
      groupIds: [],
    });
    const noProduct = await s.send('PUT', `/staff/menu/products/${newId()}/option-groups`, {
      groupIds: [],
    });

    expect(await rejected(unknown)).toEqual({ status: 422, code: 'option_group_not_found' });
    expect(await rejected(repeated)).toMatchObject({ status: 400 });
    expect((await rejected(noCategory)).status).toBe(404);
    expect((await rejected(noProduct)).status).toBe(404);
  });

  it('mais de 20 grupos → 400', async () => {
    const s = await linkStore();

    const res = await s.linkCategory(
      s.bebidas,
      Array.from({ length: 21 }, () => newId()),
    );

    expect((await rejected(res)).status).toBe(400);
  });

  it('trocar a grade de uma categoria com grupo ligado que não serve → option_group_grid_mismatch', async () => {
    const s = await linkStore();
    const empty = await s.createCategory('Vazia', s.grid.id);
    await s.linkCategory(empty, [s.borda.id]);

    const res = await s.send('PATCH', `/staff/menu/categories/${empty.id}`, {
      version: 1,
      gridId: null,
    });

    expect(await rejected(res)).toEqual(mismatch);
  });
});

describe('combo (decisão 173)', () => {
  it('variação que não existe → variant_not_found', async () => {
    const s = await linkStore();

    const res = await s.send('POST', `/staff/menu/option-groups/${s.combos.id}/items`, {
      variantId: newId(),
      priceCents: 0,
    });

    expect(await rejected(res)).toEqual({ status: 422, code: 'variant_not_found' });
  });

  it('combo de combo: o produto da variação já tem um grupo com combo', async () => {
    const s = await linkStore();
    await s.addCombo(s.combos.id, s.coca);
    await s.linkProduct(s.burger, [s.combos.id]); // o X-Burger é um combo (leva a Coca)
    const outer = await s.createOptionGroup({ name: 'Outro combo', minSelect: 0, maxSelect: 1 });

    const res = await s.addCombo(outer.id, s.burger); // um combo que leva o combo

    expect(await rejected(res)).toEqual(nesting);
  });

  it('combo de combo: o grupo já está ligado a um produto que é alvo de combo', async () => {
    const s = await linkStore();
    await s.addCombo(s.extras.id, s.coca); // a Coca é alvo de combo
    await s.linkProduct(s.coca, [s.combos.id]); // grupo sem combo ainda: aceito
    await s.addCombo(s.combos.id, s.burger).then(async (res) => {
      // O grupo Combo já chega à Coca (alvo): com opção de combo, aninha.
      expect(await rejected(res)).toEqual(nesting);
    });
  });

  it('combo de combo, pela ligação: grupo com combo em produto que é alvo → combo_nesting_not_allowed', async () => {
    const s = await linkStore();
    await s.addCombo(s.combos.id, s.coca); // a Coca é alvo
    await s.addCombo(s.extras.id, s.burger); // grupo Extras tem combo

    const product = await s.linkProduct(s.coca, [s.extras.id]);
    const category = await s.linkCategory(s.bebidas, [s.extras.id]);

    expect(await rejected(product)).toEqual(nesting);
    expect(await rejected(category)).toEqual(nesting);
  });

  it('combo de combo, pela troca de categoria: alvo de combo não entra em categoria com combo', async () => {
    const s = await linkStore();
    await s.addCombo(s.combos.id, s.coca); // a Coca é alvo
    await s.linkCategory(s.lanches, [s.combos.id]); // os lanches são combos

    const res = await s.send('PATCH', `/staff/menu/products/${s.coca.id}`, {
      categoryId: s.lanches.id,
      version: s.coca.version,
    });

    expect(await rejected(res)).toEqual(nesting);
  });

  it('o combo aponta para o produto do próprio grupo ligado → combo_nesting_not_allowed', async () => {
    const s = await linkStore();
    await s.linkProduct(s.coca, [s.combos.id]);

    const res = await s.addCombo(s.combos.id, s.coca);

    expect(await rejected(res)).toEqual(nesting);
  });

  it('combo simples: a Coca num grupo ligado ao X-Burger', async () => {
    const s = await linkStore();
    const created = await s.addCombo(s.combos.id, s.coca);
    const linked = await s.linkProduct(s.burger, [s.combos.id]);

    expect(created.status).toBe(201);
    expect(linked.status).toBe(200);
    const group = find((await staffMenuOf(s.send)).optionGroups, s.combos.id);
    expect(group.items).toHaveLength(1);
    expect(group.items[0]).toMatchObject({ name: null, variantId: s.coca.variants[0]!.id });
  });
});

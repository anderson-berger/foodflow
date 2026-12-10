// Produtos do admin (spec 013, 4.3 e 4.4; C6 na ordem do StaffMenu; C7 na parte da API).
import type { MenuProduct, MenuVariant } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { newId } from '../../../platform/ids.js';
import * as repo from '../menu.repository.js';
import {
  activateSize,
  errorOf,
  fullMenuOf,
  inTenant,
  menuStaffSetup,
  seededMenuSetup,
  staffMenuOf,
  type MenuSend,
} from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

const unknownId = '3f1f6f5e-0000-4000-8000-000000000001';

/** Uma grade com dois tamanhos ativos e uma faixa, duas categorias da grade e uma sem grade. */
async function gridStore() {
  const s = await menuStaffSetup();
  const grid = await s.createGrid();
  const medium = await activateSize(s.send, await s.createSize(grid.id, 'Média'));
  const large = await activateSize(s.send, await s.createSize(grid.id, 'Grande'));
  const prices = (cents: number) =>
    [medium, large].map((size) => ({ sizeId: size.id, priceCents: cents }));
  const tier = await s.createTier(grid.id, 'Tradicional', prices(4000));
  return {
    ...s,
    grid,
    sizes: [medium, large],
    prices,
    tier,
    salgadas: await s.createCategory('Salgadas', grid.id),
    doces: await s.createCategory('Doces', grid.id),
    bebidas: await s.createCategory('Bebidas'),
  };
}

const patch = (send: MenuSend, product: { id: string; version: number }, body: object) =>
  send('PATCH', `/staff/menu/products/${product.id}`, { version: product.version, ...body });

describe('categoria com grade: faixa ou preço próprio', () => {
  it('cria com faixa', async () => {
    const s = await gridStore();

    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      description: 'Com cebola',
      color: '#aa3300',
      tierId: s.tier.id,
    });

    expect(product).toMatchObject({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      description: 'Com cebola',
      color: '#aa3300',
      featured: false,
      active: true,
      tierId: s.tier.id,
      prices: [],
      variants: [],
      ingredientIds: [],
      photoUrl: null,
      availability: { soldOut: false, until: null },
      version: 1,
    });
  });

  it('cria com preço próprio, na ordem dos tamanhos da grade', async () => {
    const s = await gridStore();
    const [medium, large] = s.sizes;

    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Portuguesa',
      prices: [
        { sizeId: large!.id, priceCents: 6000 },
        { sizeId: medium!.id, priceCents: 5000 },
      ],
    });

    expect(product.tierId).toBeNull();
    expect(product.prices).toEqual([
      { sizeId: medium!.id, priceCents: 5000 },
      { sizeId: large!.id, priceCents: 6000 },
    ]);
  });

  it.each([
    [
      'as duas formas',
      (s: Awaited<ReturnType<typeof gridStore>>) => ({ tierId: s.tier.id, prices: s.prices(1) }),
    ],
    ['nenhuma', () => ({})],
    ['variants', () => ({ variants: [{ name: 'Única', priceCents: 1000 }] })],
    [
      'variants com a faixa',
      (s: Awaited<ReturnType<typeof gridStore>>) => ({
        tierId: s.tier.id,
        variants: [{ name: 'Única', priceCents: 1000 }],
      }),
    ],
  ])('%s → price_mode_invalid', async (_name, form) => {
    const s = await gridStore();

    const res = await s.send('POST', '/staff/menu/products', {
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      ...form(s),
    });

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'price_mode_invalid' });
    expect((await staffMenuOf(s.send)).products).toEqual([]);
  });

  it('faixa de outra grade → tier_not_found', async () => {
    const s = await gridStore();
    const other = await s.createGrid('Calzone');
    const size = await activateSize(s.send, await s.createSize(other.id, 'Único'));
    const foreign = await s.createTier(other.id, 'Única', [{ sizeId: size.id, priceCents: 1 }]);

    const res = await s.send('POST', '/staff/menu/products', {
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: foreign.id,
    });

    expect(await errorOf(res)).toMatchObject({
      status: 422,
      code: 'tier_not_found',
      details: [{ path: 'tierId', issue: foreign.id }],
    });
  });

  it('preço próprio sem um tamanho ativo → prices_incomplete, com o tamanho', async () => {
    const s = await gridStore();

    const res = await s.send('POST', '/staff/menu/products', {
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      prices: [{ sizeId: s.sizes[0]!.id, priceCents: 5000 }],
    });

    expect(await errorOf(res)).toMatchObject({
      status: 422,
      code: 'prices_incomplete',
      details: [{ path: 'sizeId', issue: s.sizes[1]!.id }],
    });
  });

  it('tamanho de outra grade → size_not_found', async () => {
    const s = await gridStore();
    const other = await s.createGrid('Calzone');
    const foreign = await s.createSize(other.id, 'Único');

    const res = await s.send('POST', '/staff/menu/products', {
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      prices: [...s.prices(1), { sizeId: foreign.id, priceCents: 1 }],
    });

    expect((await errorOf(res)).code).toBe('size_not_found');
  });

  it('troca de faixa para preço próprio e de volta', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });

    const own = await patch(s.send, product, { tierId: null, prices: s.prices(5500) });
    const ownBody = (await own.json()) as MenuProduct;
    const back = await patch(s.send, ownBody, { tierId: s.tier.id });
    const backBody = (await back.json()) as MenuProduct;

    expect(ownBody).toMatchObject({ tierId: null, version: 2 });
    expect(ownBody.prices.map((p) => p.priceCents)).toEqual([5500, 5500]);
    expect(backBody).toMatchObject({ tierId: s.tier.id, prices: [], version: 3 });
    const rows = await inTenant(s.tenantId, (tx) => repo.listProductPrices(tx));
    expect(rows).toEqual([]);
  });

  it('o preço próprio de um produto já com preço próprio é trocado inteiro', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      prices: s.prices(5000),
    });

    const res = await patch(s.send, product, { tierId: null, prices: s.prices(5200) });

    expect(((await res.json()) as MenuProduct).prices.map((p) => p.priceCents)).toEqual([
      5200, 5200,
    ]);
  });

  it.each([
    ['tierId: null sem prices', () => ({ tierId: null })],
    [
      'tierId e prices',
      (s: Awaited<ReturnType<typeof gridStore>>) => ({ tierId: s.tier.id, prices: s.prices(1) }),
    ],
  ])('PATCH com %s → price_mode_invalid, sem mudar nada', async (_name, form) => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });

    const res = await patch(s.send, product, form(s));

    expect((await errorOf(res)).code).toBe('price_mode_invalid');
    expect((await staffMenuOf(s.send)).products).toEqual([product]);
  });

  it('PATCH só com prices: troca os preços de quem já tem preço próprio; com faixa → price_mode_invalid', async () => {
    const s = await gridStore();
    const own = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Portuguesa',
      prices: s.prices(5000),
    });
    const byTier = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });

    const ok = await patch(s.send, own, { prices: s.prices(5300) });
    const incomplete = await patch(
      s.send,
      { ...own, version: 2 },
      {
        prices: [{ sizeId: s.sizes[0]!.id, priceCents: 1 }],
      },
    );
    const withTier = await patch(s.send, byTier, { prices: s.prices(5300) });

    const body = (await ok.json()) as MenuProduct;
    expect(ok.status).toBe(200);
    expect(body.prices.map((p) => p.priceCents)).toEqual([5300, 5300]);
    expect(body).toMatchObject({ tierId: null, version: 2 });
    expect((await errorOf(incomplete)).code).toBe('prices_incomplete');
    expect((await errorOf(withTier)).code).toBe('price_mode_invalid');
  });

  it('PATCH com a faixa de outra grade → tier_not_found; preço próprio incompleto → prices_incomplete', async () => {
    const s = await gridStore();
    const other = await s.createGrid('Calzone');
    const size = await activateSize(s.send, await s.createSize(other.id, 'Único'));
    const foreign = await s.createTier(other.id, 'Única', [{ sizeId: size.id, priceCents: 1 }]);
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });

    const tier = await patch(s.send, product, { tierId: foreign.id });
    const incomplete = await patch(s.send, product, {
      tierId: null,
      prices: [{ sizeId: s.sizes[0]!.id, priceCents: 1 }],
    });

    expect((await errorOf(tier)).code).toBe('tier_not_found');
    expect((await errorOf(incomplete)).code).toBe('prices_incomplete');
    expect((await staffMenuOf(s.send)).products).toEqual([product]);
  });
});

describe('categoria sem grade: variações', () => {
  it('cria com variações ativas, na ordem enviada', async () => {
    const s = await gridStore();

    const product = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [
        { name: 'Lata', priceCents: 600 },
        { name: '2 L', priceCents: 1200 },
      ],
    });

    expect(product).toMatchObject({ tierId: null, prices: [] });
    expect(product.variants.map((v) => [v.name, v.priceCents, v.sort, v.active])).toEqual([
      ['Lata', 600, 0, true],
      ['2 L', 1200, 1, true],
    ]);
    expect(product.variants[0]!.availability).toEqual({ soldOut: false, until: null });
  });

  it.each([
    ['tierId', (s: Awaited<ReturnType<typeof gridStore>>) => ({ tierId: s.tier.id })],
    ['prices', () => ({ prices: [] })],
    ['nenhuma forma', () => ({})],
  ])('%s → price_mode_invalid', async (_name, form) => {
    const s = await gridStore();

    const res = await s.send('POST', '/staff/menu/products', {
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      ...form(s),
    });

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'price_mode_invalid' });
  });

  it('PATCH com tierId ou prices → price_mode_invalid', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [{ name: 'Lata', priceCents: 600 }],
    });

    const tier = await patch(s.send, product, { tierId: s.tier.id });
    const prices = await patch(s.send, product, { tierId: null, prices: [] });

    expect((await errorOf(tier)).code).toBe('price_mode_invalid');
    expect((await errorOf(prices)).code).toBe('price_mode_invalid');
  });

  it('a última variação ativa de um produto ativo não sai; a de um inativo sai', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [
        { name: 'Lata', priceCents: 600 },
        { name: '2 L', priceCents: 1200 },
      ],
    });
    const [lata, litros] = product.variants as [MenuVariant, MenuVariant];
    const off = (variant: MenuVariant) =>
      s.send('PATCH', `/staff/menu/variants/${variant.id}`, {
        version: variant.version,
        active: false,
      });

    const first = await off(lata);
    const refused = await off(litros);
    const inactive = await patch(s.send, product, { active: false });
    const accepted = await off(litros);

    expect(first.status).toBe(200);
    expect(await errorOf(refused)).toMatchObject({ status: 422, code: 'product_without_variant' });
    expect(inactive.status).toBe(200);
    expect(accepted.status).toBe(200);
  });

  it('ativar um produto inativo sem variação ativa → product_without_variant', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [{ name: 'Lata', priceCents: 600 }],
    });
    const inactive = (await (
      await patch(s.send, product, { active: false })
    ).json()) as MenuProduct;
    const lata = product.variants[0]!;
    await s.send('PATCH', `/staff/menu/variants/${lata.id}`, { version: 1, active: false });

    const refused = await patch(s.send, inactive, { active: true });
    await s.send('PATCH', `/staff/menu/variants/${lata.id}`, { version: 2, active: true });
    const accepted = await patch(s.send, inactive, { active: true });

    expect((await errorOf(refused)).code).toBe('product_without_variant');
    expect(await accepted.json()).toMatchObject({ active: true });
  });

  it('cria, edita e reordena variações', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [{ name: 'Lata', priceCents: 600 }],
    });

    const garrafa = await s.createVariant(product.id, 'Garrafa', 900);
    const edited = await s.send('PATCH', `/staff/menu/variants/${garrafa.id}`, {
      version: garrafa.version,
      priceCents: 950,
    });
    const reordered = await s.send('PUT', `/staff/menu/products/${product.id}/variants/order`, {
      ids: [garrafa.id, product.variants[0]!.id],
    });

    expect(garrafa).toMatchObject({ sort: 1, active: true, version: 1 });
    expect(await edited.json()).toMatchObject({ priceCents: 950, version: 2 });
    expect(((await reordered.json()) as MenuVariant[]).map((v) => v.name)).toEqual([
      'Garrafa',
      'Lata',
    ]);
    const after = (await staffMenuOf(s.send)).products[0]!;
    expect(after.variants.map((v) => [v.name, v.sort])).toEqual([
      ['Garrafa', 0],
      ['Lata', 1],
    ]);
    // Criar variação não muda o version do produto.
    expect(after.version).toBe(product.version);
  });

  it('ordem de variações com id faltando, sobrando ou de outro produto → order_mismatch', async () => {
    const s = await gridStore();
    const guarana = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [
        { name: 'Lata', priceCents: 600 },
        { name: '2 L', priceCents: 1200 },
      ],
    });
    const suco = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Suco',
      variants: [{ name: 'Copo', priceCents: 700 }],
    });
    const [lata] = guarana.variants;

    const res = await Promise.all(
      [[lata!.id], [lata!.id, suco.variants[0]!.id], [lata!.id, newId()]].map((ids) =>
        s.send('PUT', `/staff/menu/products/${guarana.id}/variants/order`, { ids }),
      ),
    );

    expect(await Promise.all(res.map(async (r) => (await errorOf(r)).code))).toEqual([
      'order_mismatch',
      'order_mismatch',
      'order_mismatch',
    ]);
  });

  it('a 11ª variação → catalog_limit_reached', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [{ name: 'V1', priceCents: 100 }],
    });
    for (let n = 2; n <= 10; n += 1) await s.createVariant(product.id, `V${n}`, 100 * n);

    const res = await s.send('POST', `/staff/menu/products/${product.id}/variants`, {
      name: 'V11',
      priceCents: 1100,
    });

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'catalog_limit_reached' });
  });

  it('variação em produto de grade → price_mode_invalid; em produto inexistente → 404', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });

    const onGrid = await s.send('POST', `/staff/menu/products/${product.id}/variants`, {
      name: 'X',
      priceCents: 1,
    });
    const missing = await s.send('POST', `/staff/menu/products/${unknownId}/variants`, {
      name: 'X',
      priceCents: 1,
    });

    expect((await errorOf(onGrid)).code).toBe('price_mode_invalid');
    expect(missing.status).toBe(404);
  });

  it('variação com version antigo → version_conflict', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [{ name: 'Lata', priceCents: 600 }],
    });
    const url = `/staff/menu/variants/${product.variants[0]!.id}`;
    await s.send('PATCH', url, { version: 1, priceCents: 700 });

    const stale = await s.send('PATCH', url, { version: 1, priceCents: 800 });

    expect((await errorOf(stale)).code).toBe('version_conflict');
  });
});

describe('categoria', () => {
  it('muda entre categorias da mesma grade, e entre categorias sem grade', async () => {
    const s = await gridStore();
    const otherDrinks = await s.createCategory('Sucos');
    const pizza = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });
    const drink = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [{ name: 'Lata', priceCents: 600 }],
    });

    const moved = await patch(s.send, pizza, { categoryId: s.doces.id });
    const movedDrink = await patch(s.send, drink, { categoryId: otherDrinks.id });

    expect(await moved.json()).toMatchObject({ categoryId: s.doces.id, tierId: s.tier.id });
    expect(await movedDrink.json()).toMatchObject({ categoryId: otherDrinks.id });
  });

  it('com grade para sem grade, e o contrário → category_grid_mismatch', async () => {
    const s = await gridStore();
    const pizza = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });
    const drink = await s.createProduct({
      categoryId: s.bebidas.id,
      name: 'Guaraná',
      variants: [{ name: 'Lata', priceCents: 600 }],
    });

    const down = await patch(s.send, pizza, { categoryId: s.bebidas.id });
    const up = await patch(s.send, drink, { categoryId: s.salgadas.id });

    expect(await errorOf(down)).toMatchObject({ status: 422, code: 'category_grid_mismatch' });
    expect((await errorOf(up)).code).toBe('category_grid_mismatch');
    expect((await staffMenuOf(s.send)).products.map((p) => p.categoryId).sort()).toEqual(
      [s.salgadas.id, s.bebidas.id].sort(),
    );
  });

  it('entre grades diferentes → category_grid_mismatch', async () => {
    const s = await gridStore();
    const other = await s.createGrid('Calzone');
    const calzones = await s.createCategory('Calzones', other.id);
    const pizza = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });

    const res = await patch(s.send, pizza, { categoryId: calzones.id });

    expect((await errorOf(res)).code).toBe('category_grid_mismatch');
  });

  it('categoria inexistente → category_not_found, na criação e na edição', async () => {
    const s = await gridStore();
    const pizza = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });

    const created = await s.send('POST', '/staff/menu/products', {
      categoryId: unknownId,
      name: 'X',
      variants: [{ name: 'Y', priceCents: 1 }],
    });
    const moved = await patch(s.send, pizza, { categoryId: unknownId });

    expect(await errorOf(created)).toMatchObject({ status: 422, code: 'category_not_found' });
    expect((await errorOf(moved)).code).toBe('category_not_found');
  });
});

describe('ingredientes do produto', () => {
  it('liga, reordena e troca, na ordem enviada, sem mudar o version do produto', async () => {
    const s = await gridStore();
    const [a, b, c] = [
      await s.createIngredient('Catupiry'),
      await s.createIngredient('Bacon'),
      await s.createIngredient('Cebola'),
    ];
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });
    const put = (ids: string[]) =>
      s.send('PUT', `/staff/menu/products/${product.id}/ingredients`, { ingredientIds: ids });

    const linked = await put([a.id, b.id]);
    const reordered = await put([b.id, a.id]);
    const swapped = await put([c.id, a.id]);
    const cleared = await put([]);

    const ids = async (res: Response) => ((await res.json()) as MenuProduct).ingredientIds;
    expect(await ids(linked)).toEqual([a.id, b.id]);
    expect(await ids(reordered)).toEqual([b.id, a.id]);
    expect(await ids(swapped)).toEqual([c.id, a.id]);
    expect(await ids(cleared)).toEqual([]);
    expect((await staffMenuOf(s.send)).products[0]!.version).toBe(product.version);
  });

  it('o POST do produto liga os ingredientes na ordem enviada', async () => {
    const s = await gridStore();
    const [a, b] = [await s.createIngredient('Catupiry'), await s.createIngredient('Bacon')];

    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
      ingredientIds: [b.id, a.id],
    });

    expect(product.ingredientIds).toEqual([b.id, a.id]);
    expect((await staffMenuOf(s.send)).products[0]!.ingredientIds).toEqual([b.id, a.id]);
  });

  it('id que não existe ou é de outro tenant → ingredient_not_found, e nada é gravado', async () => {
    const s = await gridStore();
    const other = await gridStore();
    const mine = await s.createIngredient('Catupiry');
    const foreign = await other.createIngredient('Bacon');
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
      ingredientIds: [mine.id],
    });

    const put = await s.send('PUT', `/staff/menu/products/${product.id}/ingredients`, {
      ingredientIds: [mine.id, foreign.id],
    });
    const post = await s.send('POST', '/staff/menu/products', {
      categoryId: s.salgadas.id,
      name: 'Outra',
      tierId: s.tier.id,
      ingredientIds: [unknownId],
    });

    expect(await errorOf(put)).toMatchObject({
      status: 422,
      code: 'ingredient_not_found',
      details: [{ path: 'ingredientIds', issue: foreign.id }],
    });
    expect((await errorOf(post)).code).toBe('ingredient_not_found');
    const menu = await staffMenuOf(s.send);
    expect(menu.products).toHaveLength(1);
    expect(menu.products[0]!.ingredientIds).toEqual([mine.id]);
  });

  it('repetido ou mais de 30 → 400; produto inexistente → 404', async () => {
    const s = await gridStore();
    const a = await s.createIngredient('Catupiry');
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });
    const url = `/staff/menu/products/${product.id}/ingredients`;

    const repeated = await s.send('PUT', url, { ingredientIds: [a.id, a.id] });
    const tooMany = await s.send('PUT', url, {
      ingredientIds: Array.from({ length: 31 }, () => newId()),
    });
    const missing = await s.send('PUT', `/staff/menu/products/${unknownId}/ingredients`, {
      ingredientIds: [],
    });

    expect(repeated.status).toBe(400);
    expect(tooMany.status).toBe(400);
    expect(missing.status).toBe(404);
  });
});

describe('edição e limite', () => {
  it('edita nome, descrição, cor, destaque e ativo, e confere o version', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      color: '#aa3300',
      tierId: s.tier.id,
    });

    const ok = await patch(s.send, product, {
      name: 'Calabresa especial',
      description: 'Nova',
      color: null,
      featured: true,
      active: false,
    });
    const stale = await patch(s.send, product, { name: 'Outra' });

    expect(await ok.json()).toMatchObject({
      name: 'Calabresa especial',
      description: 'Nova',
      color: null,
      featured: true,
      active: false,
      version: 2,
    });
    expect((await errorOf(stale)).code).toBe('version_conflict');
  });

  it('corpo vazio, cor inválida e nome longo → 400; produto inexistente → 404', async () => {
    const s = await gridStore();
    const product = await s.createProduct({
      categoryId: s.salgadas.id,
      name: 'Calabresa',
      tierId: s.tier.id,
    });

    const empty = await patch(s.send, product, {});
    const color = await patch(s.send, product, { color: 'vermelho' });
    const long = await s.send('POST', '/staff/menu/products', {
      categoryId: s.salgadas.id,
      name: 'x'.repeat(61),
      tierId: s.tier.id,
    });
    const missing = await s.send('PATCH', `/staff/menu/products/${unknownId}`, {
      version: 1,
      name: 'X',
    });

    expect([empty.status, color.status, long.status, missing.status]).toEqual([400, 400, 400, 404]);
  });

  it('o 201º produto → catalog_limit_reached', async () => {
    const s = await gridStore();
    await inTenant(s.tenantId, async (tx) => {
      for (let n = 0; n < 200; n += 1) {
        await repo.insertProduct(tx, {
          id: newId(),
          categoryId: s.bebidas.id,
          name: `Item ${n}`,
        });
      }
    });

    const res = await s.send('POST', '/staff/menu/products', {
      categoryId: s.bebidas.id,
      name: 'Excedente',
      variants: [{ name: 'Único', priceCents: 100 }],
    });

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'catalog_limit_reached' });
  });
});

describe('ordem no StaffMenu (C6, admin)', () => {
  it('por categoria; dentro dela, destaques primeiro e depois o nome em pt-BR', async () => {
    const s = await gridStore();
    const create = (categoryId: string, name: string, featured = false) =>
      s.createProduct({ categoryId, name, featured, tierId: s.tier.id });
    await create(s.doces.id, 'Brigadeiro');
    await create(s.salgadas.id, 'Zebra');
    await create(s.salgadas.id, 'Árvore');
    await create(s.salgadas.id, 'Calabresa');
    await create(s.salgadas.id, 'Portuguesa', true);
    await create(s.salgadas.id, 'Atum', true);
    await create(s.salgadas.id, 'Abacaxi');

    const menu = await staffMenuOf(s.send);

    expect(menu.products.map((p) => p.name)).toEqual([
      'Atum',
      'Portuguesa',
      'Abacaxi',
      'Árvore',
      'Calabresa',
      'Zebra',
      'Brigadeiro',
    ]);
    // A ordem das categorias manda: Doces vai para o começo.
    await s.send('PUT', '/staff/menu/categories/order', {
      ids: [s.doces.id, s.salgadas.id, s.bebidas.id],
    });
    expect((await staffMenuOf(s.send)).products[0]!.name).toBe('Brigadeiro');
  });

  it('inativos aparecem, e as variações saem por (sort, name)', async () => {
    const { send, menu, tenantId } = await seededMenuSetup();

    const stored = await fullMenuOf(tenantId);

    expect(menu.products.map((p) => p.name)).toEqual(['Calabresa', 'Guaraná']);
    expect(stored).toEqual(menu);
    expect(menu.products[1]!.variants.map((v) => v.name)).toEqual(['Lata', '2 L']);
    expect((await staffMenuOf(send)).products).toEqual(menu.products);
  });
});

describe('isolamento nos corpos', () => {
  it('categoria, faixa e ingrediente de B nos corpos de A → 422 e nada gravado', async () => {
    const a = await seededMenuSetup();
    const b = await seededMenuSetup();
    const before = await fullMenuOf(a.tenantId);
    const own = a.menu.products[0]!;

    const responses = await Promise.all([
      a.send('POST', '/staff/menu/products', {
        categoryId: b.menu.categories[0]!.id,
        name: 'X',
        tierId: b.menu.tiers[0]!.id,
      }),
      a.send('POST', '/staff/menu/products', {
        categoryId: a.menu.categories[0]!.id,
        name: 'X',
        tierId: b.menu.tiers[0]!.id,
      }),
      a.send('POST', '/staff/menu/products', {
        categoryId: a.menu.categories[0]!.id,
        name: 'X',
        tierId: a.menu.tiers[0]!.id,
        ingredientIds: [b.menu.ingredients[0]!.id],
      }),
      patch(a.send, own, { categoryId: b.menu.categories[0]!.id }),
      patch(a.send, own, { tierId: b.menu.tiers[0]!.id }),
    ]);

    expect(responses.map((r) => r.status)).toEqual([422, 422, 422, 422, 422]);
    await expect(fullMenuOf(a.tenantId)).resolves.toEqual(before);
  });
});

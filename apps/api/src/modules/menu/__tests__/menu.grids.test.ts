// Grades e tamanhos do admin (spec 013, 4.1; C3): preços completos ao ativar um tamanho.
import type { MenuGrid, MenuSize } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { activateSize, errorOf, fullMenuOf, menuStaffSetup, staffMenuOf } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

describe('grades', () => {
  it('cria com os defaults do banco e põe no fim', async () => {
    const s = await menuStaffSetup();
    const first = await s.createGrid('Pizza');
    const second = await s.createGrid('Calzone', {
      partLabel: 'recheio',
      allowMixedCategories: false,
    });

    expect(first).toMatchObject({
      name: 'Pizza',
      partLabel: 'sabor',
      partLabelPlural: 'sabores',
      pricingRule: 'highest',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
      sort: 0,
      sizes: [],
      version: 1,
    });
    expect(second).toMatchObject({ partLabel: 'recheio', allowMixedCategories: false, sort: 1 });
  });

  it('edita e confere o version', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();

    const ok = await s.send('PATCH', `/staff/menu/grids/${grid.id}`, {
      version: 1,
      pricingRule: 'average',
    });
    const stale = await s.send('PATCH', `/staff/menu/grids/${grid.id}`, { version: 1, name: 'X' });

    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ pricingRule: 'average', version: 2 });
    expect(await errorOf(stale)).toMatchObject({ status: 409, code: 'version_conflict' });
  });

  it('recusa corpo sem nenhum campo além do version', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();

    const res = await s.send('PATCH', `/staff/menu/grids/${grid.id}`, { version: 1 });

    expect(res.status).toBe(400);
  });
});

describe('tamanhos', () => {
  it('nasce inativo, no fim da grade, e aparece na grade do GET', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();

    const small = await s.createSize(grid.id, 'Pequena', { diameterCm: 25, slices: 6 });
    const large = await s.createSize(grid.id, 'Grande');

    expect(small).toMatchObject({ gridId: grid.id, active: false, sort: 0, diameterCm: 25 });
    expect(large).toMatchObject({ sort: 1, diameterCm: null, slices: null, maxParts: 2 });
    const menu = await staffMenuOf(s.send);
    expect(menu.grids[0]!.sizes.map((size) => size.name)).toEqual(['Pequena', 'Grande']);
  });

  it('grid_not_found com o gridId inexistente', async () => {
    const s = await menuStaffSetup();

    const res = await s.send('POST', '/staff/menu/sizes', {
      gridId: '3f1f6f5e-0000-4000-8000-000000000001',
      name: 'Grande',
      maxParts: 2,
    });

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'grid_not_found' });
  });

  it('ativa um tamanho sem nada pendente, e desativa', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();
    const size = await s.createSize(grid.id, 'Grande');

    const active = await activateSize(s.send, size);
    const off = await s.send('PATCH', `/staff/menu/sizes/${size.id}`, {
      version: active.version,
      active: false,
    });

    expect(active.active).toBe(true);
    expect(await off.json()).toMatchObject({ active: false });
  });

  it('C3: ativar com faixa, produto de preço próprio e opção sem preço → as três pendências', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();
    const base = await s.createSize(grid.id, 'Média');
    const baseActive = await activateSize(s.send, base);
    const tier = await s.createTier(grid.id, 'Tradicional', [
      { sizeId: baseActive.id, priceCents: 4000 },
    ]);
    const category = await s.createCategory('Salgadas', grid.id);
    const own = await s.createProduct({
      categoryId: category.id,
      name: 'Própria',
      prices: [{ sizeId: baseActive.id, priceCents: 4500 }],
    });
    const byTier = await s.createProduct({
      categoryId: category.id,
      name: 'Por faixa',
      tierId: tier.id,
    });
    const inactive = await s.createProduct({
      categoryId: category.id,
      name: 'Inativa',
      prices: [{ sizeId: baseActive.id, priceCents: 4500 }],
    });
    await s.send('PATCH', `/staff/menu/products/${inactive.id}`, {
      version: inactive.version,
      active: false,
    });
    const borda = await s.createOptionGroup({
      name: 'Borda',
      minSelect: 0,
      maxSelect: 1,
      gridId: grid.id,
    });
    const { id: itemId } = await s.createOptionItem(borda.id, {
      name: 'Catupiry',
      prices: [{ sizeId: baseActive.id, priceCents: 800 }],
    });
    const big = await s.createSize(grid.id, 'Grande');

    const res = await s.send('PATCH', `/staff/menu/sizes/${big.id}`, {
      version: big.version,
      active: true,
    });

    const error = await errorOf(res);
    expect(error).toMatchObject({ status: 422, code: 'prices_incomplete' });
    expect(error.details).toEqual([
      { path: 'tierId', issue: tier.id },
      { path: 'productId', issue: own.id },
      { path: 'itemId', issue: itemId },
    ]);
    expect(error.details!.map((d) => d.issue)).not.toContain(byTier.id);
    expect(error.details!.map((d) => d.issue)).not.toContain(inactive.id);
    const stored = (await fullMenuOf(s.tenantId)).grids[0]!.sizes.find((x) => x.id === big.id);
    expect(stored!.active).toBe(false);
  });

  it('ativa depois que as pendências têm preço', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();
    const size = await s.createSize(grid.id, 'Média');
    const active = await activateSize(s.send, size);
    const tier = await s.createTier(grid.id, 'Tradicional', [{ sizeId: active.id, priceCents: 1 }]);
    const big = await s.createSize(grid.id, 'Grande');
    const blocked = await s.send('PATCH', `/staff/menu/sizes/${big.id}`, {
      version: 1,
      active: true,
    });
    expect(blocked.status).toBe(422);

    const fixed = await s.send('PATCH', `/staff/menu/tiers/${tier.id}`, {
      version: tier.version,
      prices: [
        { sizeId: active.id, priceCents: 4000 },
        { sizeId: big.id, priceCents: 5000 },
      ],
    });
    const ok = await s.send('PATCH', `/staff/menu/sizes/${big.id}`, { version: 1, active: true });

    expect(fixed.status).toBe(200);
    expect(ok.status).toBe(200);
  });

  it('edita o maxParts e confere o version', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();
    const size: MenuSize = await s.createSize(grid.id, 'Grande');

    const ok = await s.send('PATCH', `/staff/menu/sizes/${size.id}`, { version: 1, maxParts: 3 });
    const stale = await s.send('PATCH', `/staff/menu/sizes/${size.id}`, {
      version: 1,
      maxParts: 4,
    });

    expect(await ok.json()).toMatchObject({ maxParts: 3, version: 2 });
    expect((await errorOf(stale)).code).toBe('version_conflict');
  });

  it('tamanho de outra grade num preço de faixa → size_not_found', async () => {
    const s = await menuStaffSetup();
    const pizza = await s.createGrid('Pizza');
    const drinks: MenuGrid = await s.createGrid('Bebida');
    const otherSize = await s.createSize(drinks.id, 'Litro');

    const res = await s.send('POST', '/staff/menu/tiers', {
      gridId: pizza.id,
      name: 'Tradicional',
      prices: [{ sizeId: otherSize.id, priceCents: 1000 }],
    });

    expect(await errorOf(res)).toMatchObject({
      status: 422,
      code: 'size_not_found',
      details: [{ path: 'sizeId', issue: otherSize.id }],
    });
  });
});

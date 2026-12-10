// Categorias do admin (spec 013, 4.2).
import { describe, expect, it, vi } from 'vitest';
import { errorOf, menuStaffSetup } from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

describe('categorias', () => {
  it('cria com e sem grade, no fim da lista', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();

    const bebidas = await s.createCategory('Bebidas');
    const salgadas = await s.createCategory('Salgadas', grid.id);

    expect(bebidas).toMatchObject({ gridId: null, active: true, sort: 0 });
    expect(salgadas).toMatchObject({ gridId: grid.id, sort: 1 });
  });

  it('grid_not_found na criação e na edição', async () => {
    const s = await menuStaffSetup();
    const gridId = '3f1f6f5e-0000-4000-8000-000000000001';
    const category = await s.createCategory('Bebidas');

    const created = await s.send('POST', '/staff/menu/categories', { name: 'X', gridId });
    const updated = await s.send('PATCH', `/staff/menu/categories/${category.id}`, {
      version: 1,
      gridId,
    });

    expect((await errorOf(created)).code).toBe('grid_not_found');
    expect((await errorOf(updated)).code).toBe('grid_not_found');
  });

  it('troca a grade quando não há produto, e tira com null', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();
    const category = await s.createCategory('Salgadas');

    const set = await s.send('PATCH', `/staff/menu/categories/${category.id}`, {
      version: 1,
      gridId: grid.id,
    });
    const cleared = await s.send('PATCH', `/staff/menu/categories/${category.id}`, {
      version: 2,
      gridId: null,
    });

    expect(await set.json()).toMatchObject({ gridId: grid.id, version: 2 });
    expect(await cleared.json()).toMatchObject({ gridId: null, version: 3 });
  });

  it('com um produto, ativo ou não, trocar a grade → category_has_products', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();
    const other = await s.createGrid('Calzone');
    const category = await s.createCategory('Salgadas', grid.id);
    const product = await s.createProduct({
      categoryId: category.id,
      name: 'Calabresa',
      prices: [],
    });
    await s.send('PATCH', `/staff/menu/products/${product.id}`, {
      version: product.version,
      active: false,
    });

    const swap = await s.send('PATCH', `/staff/menu/categories/${category.id}`, {
      version: 1,
      gridId: other.id,
    });
    const clear = await s.send('PATCH', `/staff/menu/categories/${category.id}`, {
      version: 1,
      gridId: null,
    });

    expect(await errorOf(swap)).toMatchObject({ status: 422, code: 'category_has_products' });
    expect((await errorOf(clear)).code).toBe('category_has_products');
  });

  it('com produto, mandar a mesma grade e mudar nome e ativo é aceito', async () => {
    const s = await menuStaffSetup();
    const grid = await s.createGrid();
    const category = await s.createCategory('Salgadas', grid.id);
    await s.createProduct({ categoryId: category.id, name: 'Calabresa', prices: [] });

    const res = await s.send('PATCH', `/staff/menu/categories/${category.id}`, {
      version: 1,
      gridId: grid.id,
      name: 'Tradicionais',
      active: false,
    });

    expect(await res.json()).toMatchObject({
      name: 'Tradicionais',
      active: false,
      gridId: grid.id,
    });
  });
});

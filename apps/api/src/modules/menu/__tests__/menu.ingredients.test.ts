// Ingredientes do admin (spec 013, 4.4; C7 na parte da API).
import { describe, expect, it, vi } from 'vitest';
import {
  errorOf,
  ingredientIdsOf,
  menuStaffSetup,
  productExists,
  staffMenuOf,
} from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

describe('ingredientes', () => {
  it.each(['catupiry ', 'Catupíry', 'CATUPIRY', '  Catupiry'])(
    '"%s" é o mesmo que "Catupiry" → ingredient_duplicated',
    async (name) => {
      const s = await menuStaffSetup();
      await s.createIngredient('Catupiry');

      const res = await s.send('POST', '/staff/menu/ingredients', { name });

      expect(await errorOf(res)).toMatchObject({ status: 422, code: 'ingredient_duplicated' });
      expect((await staffMenuOf(s.send)).ingredients).toHaveLength(1);
    },
  );

  it('espaços do meio colapsam na comparação', async () => {
    const s = await menuStaffSetup();
    await s.createIngredient('Queijo   prato');

    const res = await s.send('POST', '/staff/menu/ingredients', { name: 'queijo prato' });

    expect((await errorOf(res)).code).toBe('ingredient_duplicated');
  });

  it('renomear para o nome de outro é recusado; mudar só a caixa do próprio é aceito', async () => {
    const s = await menuStaffSetup();
    const cheddar = await s.createIngredient('Cheddar');
    const bacon = await s.createIngredient('Bacon');

    const clash = await s.send('PATCH', `/staff/menu/ingredients/${bacon.id}`, {
      version: 1,
      name: 'cheddar',
    });
    const own = await s.send('PATCH', `/staff/menu/ingredients/${cheddar.id}`, {
      version: 1,
      name: 'CHEDDAR',
    });
    const stale = await s.send('PATCH', `/staff/menu/ingredients/${cheddar.id}`, {
      version: 1,
      name: 'X',
    });

    expect((await errorOf(clash)).code).toBe('ingredient_duplicated');
    expect(await own.json()).toMatchObject({ name: 'CHEDDAR', version: 2 });
    expect((await errorOf(stale)).code).toBe('version_conflict');
  });

  it('a lista sai por nome, em pt-BR', async () => {
    const s = await menuStaffSetup();
    for (const name of ['Ovo', 'Azeitona', 'Álcool', 'Bacon']) await s.createIngredient(name);

    const menu = await staffMenuOf(s.send);

    expect(menu.ingredients.map((i) => i.name)).toEqual(['Álcool', 'Azeitona', 'Bacon', 'Ovo']);
  });

  it('C7: apagar um ingrediente ligado a um produto tira a ligação e mantém o produto', async () => {
    const s = await menuStaffSetup();
    const category = await s.createCategory('Salgadas');
    const catupiry = await s.createIngredient('Catupiry');
    const bacon = await s.createIngredient('Bacon');
    const { id: productId } = await s.createProduct({
      categoryId: category.id,
      name: 'Calabresa',
      variants: [{ name: 'Único', priceCents: 1000 }],
      ingredientIds: [catupiry.id, bacon.id],
    });

    const res = await s.send('DELETE', `/staff/menu/ingredients/${catupiry.id}`);

    expect(res.status).toBe(204);
    expect(await ingredientIdsOf(s.tenantId, productId)).toEqual([bacon.id]);
    expect(await productExists(s.tenantId, productId)).toBe(true);
    expect((await staffMenuOf(s.send)).products[0]!.ingredientIds).toEqual([bacon.id]);
    expect((await staffMenuOf(s.send)).ingredients.map((i) => i.id)).toEqual([bacon.id]);
  });

  it('apagar um ingrediente inexistente → 404', async () => {
    const s = await menuStaffSetup();

    const res = await s.send(
      'DELETE',
      '/staff/menu/ingredients/3f1f6f5e-0000-4000-8000-000000000001',
    );

    expect(await errorOf(res)).toMatchObject({ status: 404, code: 'not_found' });
  });
});

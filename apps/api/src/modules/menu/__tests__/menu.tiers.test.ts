// Faixas de preço do admin (spec 013, 4.1; C3).
import { describe, expect, it, vi } from 'vitest';
import { activateSize, errorOf, menuStaffSetup, staffMenuOf } from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

async function gridWithSizes() {
  const s = await menuStaffSetup();
  const grid = await s.createGrid();
  const medium = await activateSize(s.send, await s.createSize(grid.id, 'Média'));
  const large = await activateSize(s.send, await s.createSize(grid.id, 'Grande'));
  const spare = await s.createSize(grid.id, 'Gigante'); // inativo
  return { s, grid, medium, large, spare };
}

describe('faixas', () => {
  it('criar sem o preço de um tamanho ativo → prices_incomplete', async () => {
    const { s, grid, medium, large } = await gridWithSizes();

    const res = await s.send('POST', '/staff/menu/tiers', {
      gridId: grid.id,
      name: 'Tradicional',
      prices: [{ sizeId: medium.id, priceCents: 4000 }],
    });

    expect(await errorOf(res)).toMatchObject({
      status: 422,
      code: 'prices_incomplete',
      details: [{ path: 'sizeId', issue: large.id }],
    });
    expect((await staffMenuOf(s.send)).tiers).toEqual([]);
  });

  it('criar com preço de tamanho inativo é aceito, e sai na ordem dos tamanhos', async () => {
    const { s, grid, medium, large, spare } = await gridWithSizes();

    const tier = await s.createTier(grid.id, 'Tradicional', [
      { sizeId: spare.id, priceCents: 7000 },
      { sizeId: large.id, priceCents: 5000 },
      { sizeId: medium.id, priceCents: 4000 },
    ]);

    expect(tier.prices).toEqual([
      { sizeId: medium.id, priceCents: 4000 },
      { sizeId: large.id, priceCents: 5000 },
      { sizeId: spare.id, priceCents: 7000 },
    ]);
    expect(tier).toMatchObject({ gridId: grid.id, sort: 0, version: 1 });
  });

  it('editar os preços deixando um tamanho ativo de fora → prices_incomplete, e nada muda', async () => {
    const { s, grid, medium, large } = await gridWithSizes();
    const tier = await s.createTier(grid.id, 'Tradicional', [
      { sizeId: medium.id, priceCents: 4000 },
      { sizeId: large.id, priceCents: 5000 },
    ]);

    const res = await s.send('PATCH', `/staff/menu/tiers/${tier.id}`, {
      version: tier.version,
      name: 'Outra',
      prices: [{ sizeId: medium.id, priceCents: 1 }],
    });

    expect((await errorOf(res)).code).toBe('prices_incomplete');
    const stored = (await staffMenuOf(s.send)).tiers[0]!;
    expect(stored).toMatchObject({ name: 'Tradicional', version: 1, prices: tier.prices });
  });

  it('editar só o nome mantém os preços; version velho é recusado', async () => {
    const { s, grid, medium, large } = await gridWithSizes();
    const tier = await s.createTier(grid.id, 'Tradicional', [
      { sizeId: medium.id, priceCents: 4000 },
      { sizeId: large.id, priceCents: 5000 },
    ]);

    const ok = await s.send('PATCH', `/staff/menu/tiers/${tier.id}`, { version: 1, name: 'Nova' });
    const stale = await s.send('PATCH', `/staff/menu/tiers/${tier.id}`, { version: 1, name: 'X' });

    expect(await ok.json()).toMatchObject({ name: 'Nova', version: 2, prices: tier.prices });
    expect((await errorOf(stale)).code).toBe('version_conflict');
  });

  it('grid_not_found na criação com a grade inexistente', async () => {
    const s = await menuStaffSetup();

    const res = await s.send('POST', '/staff/menu/tiers', {
      gridId: '3f1f6f5e-0000-4000-8000-000000000001',
      name: 'X',
      prices: [],
    });

    expect((await errorOf(res)).code).toBe('grid_not_found');
  });
});

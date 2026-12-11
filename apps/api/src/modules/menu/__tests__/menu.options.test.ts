// Grupos, opções e o mínimo atendível do admin (spec 013, 4.5).
import type { MenuOptionGroup, MenuOptionItem } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { newId } from '../../../platform/ids.js';
import * as repo from '../menu.repository.js';
import {
  activateSize,
  errorOf,
  fullMenuOf,
  inTenant,
  menuStaffSetup,
  staffMenuOf,
} from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

const G = '/staff/menu/option-groups';

const rejected = async (res: Response) => {
  const { status, code } = await errorOf(res);
  return { status, code };
};
const UNSATISFIABLE = { status: 422, code: 'option_group_unsatisfiable' };

/** Uma grade com dois tamanhos ativos, um grupo de grade (Borda) e um sem grade (Extras). */
async function optionStore() {
  const s = await menuStaffSetup();
  const grid = await s.createGrid();
  const medium = await activateSize(s.send, await s.createSize(grid.id, 'Média'));
  const large = await activateSize(s.send, await s.createSize(grid.id, 'Grande'));
  const prices = (cents: number) =>
    [medium, large].map((size) => ({ sizeId: size.id, priceCents: cents }));
  const borda = await s.createOptionGroup({
    name: 'Borda',
    minSelect: 0,
    maxSelect: 1,
    gridId: grid.id,
  });
  const extras = await s.createOptionGroup({ name: 'Extras', minSelect: 0, maxSelect: 3 });
  return { ...s, grid, sizes: [medium, large], prices, borda, extras };
}

/** Grava direto no banco, sem passar pela trava: é o que deixa um grupo "já quebrado". */
async function seedDirect(
  tenantId: string,
  group: { minSelect: number; maxSelect: number; active?: boolean },
  items: { active: boolean }[],
) {
  const groupId = newId();
  await inTenant(tenantId, async (tx) => {
    await repo.insertOptionGroup(tx, { id: groupId, name: 'Direto', ...group });
    for (const [sort, { active }] of items.entries()) {
      await repo.insertOptionItem(tx, {
        id: newId(),
        groupId,
        name: `Opção ${sort}`,
        priceCents: 100,
        sort,
        active,
      });
    }
  });
  return groupId;
}

const groupOf = async (tenantId: string, id: string) =>
  (await fullMenuOf(tenantId)).optionGroups.find((g) => g.id === id)!;

describe('grupos', () => {
  it('cria com e sem grade, no fim da lista, e o StaffMenu traz os dois', async () => {
    const s = await optionStore();

    expect(s.borda).toMatchObject({
      gridId: s.grid.id,
      allowPerPart: false,
      active: true,
      items: [],
      sort: 0,
      version: 1,
    });
    expect(s.extras).toMatchObject({ gridId: null, sort: 1 });
    expect((await staffMenuOf(s.send)).optionGroups.map((g) => g.name)).toEqual([
      'Borda',
      'Extras',
    ]);
  });

  it('allowPerPart com grade é aceito; sem grade, price_mode_invalid (criar e editar)', async () => {
    const s = await optionStore();

    const withGrid = await s.createOptionGroup({
      name: 'Cobertura',
      minSelect: 0,
      maxSelect: 2,
      gridId: s.grid.id,
      allowPerPart: true,
    });
    const created = await s.send('POST', G, {
      name: 'X',
      minSelect: 0,
      maxSelect: 1,
      allowPerPart: true,
    });
    const edited = await s.send('PATCH', `${G}/${s.extras.id}`, {
      version: 1,
      allowPerPart: true,
    });

    expect(withGrid.allowPerPart).toBe(true);
    expect(await rejected(created)).toEqual({ status: 422, code: 'price_mode_invalid' });
    expect(await rejected(edited)).toEqual({ status: 422, code: 'price_mode_invalid' });
  });

  it('grid_not_found; min maior que max e max 0 são 400', async () => {
    const s = await menuStaffSetup();

    const grid = await s.send('POST', G, {
      name: 'X',
      minSelect: 0,
      maxSelect: 1,
      gridId: newId(),
    });
    const minMax = await s.send('POST', G, { name: 'X', minSelect: 3, maxSelect: 2 });
    const zero = await s.send('POST', G, { name: 'X', minSelect: 0, maxSelect: 0 });

    expect(await rejected(grid)).toEqual({ status: 422, code: 'grid_not_found' });
    expect((await rejected(minMax)).status).toBe(400);
    expect((await rejected(zero)).status).toBe(400);
  });

  it('edita nome e ativo, e o gridId não muda', async () => {
    const s = await optionStore();

    const res = await s.send('PATCH', `${G}/${s.borda.id}`, {
      version: 1,
      name: 'Bordas',
      active: false,
      gridId: newId(),
    });

    expect(await res.json()).toMatchObject({
      name: 'Bordas',
      active: false,
      gridId: s.grid.id,
      version: 2,
    });
  });

  it('versão antiga → 409; id que não existe → 404', async () => {
    const s = await optionStore();
    await s.send('PATCH', `${G}/${s.extras.id}`, { version: 1, name: 'Novo' });

    const stale = await s.send('PATCH', `${G}/${s.extras.id}`, { version: 1, name: 'Outro' });
    const missing = await s.send('PATCH', `${G}/${newId()}`, { version: 1, name: 'Outro' });

    expect(await rejected(stale)).toEqual({ status: 409, code: 'version_conflict' });
    expect(await rejected(missing)).toEqual({ status: 404, code: 'not_found' });
  });

  it('reordena os grupos, e a lista sai na ordem nova', async () => {
    const s = await optionStore();

    const res = await s.send('PUT', `${G}/order`, { ids: [s.extras.id, s.borda.id] });

    expect(((await res.json()) as MenuOptionGroup[]).map((g) => g.name)).toEqual([
      'Extras',
      'Borda',
    ]);
    expect((await staffMenuOf(s.send)).optionGroups.map((g) => g.name)).toEqual([
      'Extras',
      'Borda',
    ]);
    const missing = await s.send('PUT', `${G}/order`, { ids: [s.extras.id] });
    expect(await rejected(missing)).toEqual({ status: 422, code: 'order_mismatch' });
  });
});

describe('opções', () => {
  it('cria nas três formas: grade, sem grade e combo (sem preço no grupo de grade)', async () => {
    const s = await optionStore();
    const category = await s.createCategory('Bebidas');
    const coca = await s.createProduct({
      categoryId: category.id,
      name: 'Coca-Cola',
      variants: [{ name: '350 ml', priceCents: 600 }],
    });

    const grade = await s.createOptionItem(s.borda.id, { name: 'Catupiry', prices: s.prices(800) });
    const plain = await s.createOptionItem(s.extras.id, { name: 'Bacon', priceCents: 500 });
    const combo = await s.createOptionItem(s.extras.id, {
      variantId: coca.variants[0]!.id,
      priceCents: 0,
    });

    expect(grade).toMatchObject({
      name: 'Catupiry',
      priceCents: null,
      variantId: null,
      sort: 0,
      active: true,
      availability: { soldOut: false, until: null },
    });
    expect(grade.prices).toEqual(s.prices(800));
    expect(plain).toMatchObject({ name: 'Bacon', priceCents: 500, prices: [], sort: 0 });
    expect(combo).toMatchObject({
      name: null,
      priceCents: 0,
      variantId: coca.variants[0]!.id,
      prices: [],
      sort: 1,
    });
  });

  it('price_mode_invalid em cada forma errada', async () => {
    const s = await optionStore();
    const category = await s.createCategory('Bebidas');
    const coca = await s.createProduct({
      categoryId: category.id,
      name: 'Coca-Cola',
      variants: [{ name: '350 ml', priceCents: 600 }],
    });
    const post = (groupId: string, body: object) => s.send('POST', `${G}/${groupId}/items`, body);

    const answers = await Promise.all([
      post(s.borda.id, { name: 'Catupiry', priceCents: 500 }), // preço simples em grupo de grade
      post(s.borda.id, { variantId: coca.variants[0]!.id, priceCents: 0 }), // combo em grupo de grade
      post(s.extras.id, { name: 'Bacon', prices: s.prices(100) }), // preços por tamanho sem grade
    ]);

    for (const res of answers) {
      expect(await rejected(res)).toEqual({ status: 422, code: 'price_mode_invalid' });
    }
    // Forma que não existe: 400 do Zod.
    expect((await rejected(await post(s.extras.id, { name: 'Bacon' }))).status).toBe(400);
    expect(
      (
        await rejected(
          await post(s.extras.id, { name: 'Bacon', priceCents: 1, variantId: newId() }),
        )
      ).status,
    ).toBe(400);
  });

  it('opção de grade sem preço num tamanho ativo → prices_incomplete; tamanho de outra grade → size_not_found', async () => {
    const s = await optionStore();
    const other = await s.createGrid('Calzone');
    const foreign = await s.createSize(other.id, 'Único');

    const missing = await s.send('POST', `${G}/${s.borda.id}/items`, {
      name: 'Catupiry',
      prices: [{ sizeId: s.sizes[0]!.id, priceCents: 800 }],
    });
    const unknown = await s.send('POST', `${G}/${s.borda.id}/items`, {
      name: 'Catupiry',
      prices: [...s.prices(800), { sizeId: foreign.id, priceCents: 1 }],
    });

    const error = await errorOf(missing);
    expect(error).toMatchObject({ status: 422, code: 'prices_incomplete' });
    expect(error.details).toEqual([{ path: 'sizeId', issue: s.sizes[1]!.id }]);
    expect(await rejected(unknown)).toEqual({ status: 422, code: 'size_not_found' });
    expect((await staffMenuOf(s.send)).optionGroups[0]!.items).toEqual([]);
  });

  it('grupo que não existe → 404', async () => {
    const s = await optionStore();

    const res = await s.send('POST', `${G}/${newId()}/items`, { name: 'X', priceCents: 1 });

    expect(await rejected(res)).toEqual({ status: 404, code: 'not_found' });
  });

  it('edita nome, preço e ativo; troca os preços por tamanho', async () => {
    const s = await optionStore();
    const grade = await s.createOptionItem(s.borda.id, { name: 'Catupiry', prices: s.prices(800) });
    const plain = await s.createOptionItem(s.extras.id, { name: 'Bacon', priceCents: 500 });

    const renamed = await s.send('PATCH', `/staff/menu/option-items/${plain.id}`, {
      version: 1,
      name: 'Bacon crocante',
      priceCents: 600,
    });
    const repriced = await s.send('PATCH', `/staff/menu/option-items/${grade.id}`, {
      version: 1,
      prices: s.prices(900),
    });
    const off = await s.send('PATCH', `/staff/menu/option-items/${grade.id}`, {
      version: 2,
      active: false,
    });

    expect(await renamed.json()).toMatchObject({ name: 'Bacon crocante', priceCents: 600 });
    expect(await repriced.json()).toMatchObject({ version: 2, prices: s.prices(900) });
    expect(await off.json()).toMatchObject({ active: false, version: 3 });
  });

  it('price_mode_invalid na edição: preço simples em grade, preços sem grade e nome no combo', async () => {
    const s = await optionStore();
    const category = await s.createCategory('Bebidas');
    const coca = await s.createProduct({
      categoryId: category.id,
      name: 'Coca-Cola',
      variants: [{ name: '350 ml', priceCents: 600 }],
    });
    const grade = await s.createOptionItem(s.borda.id, { name: 'Catupiry', prices: s.prices(800) });
    const plain = await s.createOptionItem(s.extras.id, { name: 'Bacon', priceCents: 500 });
    const combo = await s.createOptionItem(s.extras.id, {
      variantId: coca.variants[0]!.id,
      priceCents: 0,
    });
    const patch = (id: string, body: object) =>
      s.send('PATCH', `/staff/menu/option-items/${id}`, { version: 1, ...body });

    const answers = await Promise.all([
      patch(grade.id, { priceCents: 1 }),
      patch(plain.id, { prices: s.prices(1) }),
      patch(combo.id, { name: 'Coca' }),
    ]);

    for (const res of answers) {
      expect(await rejected(res)).toEqual({ status: 422, code: 'price_mode_invalid' });
    }
    // O acréscimo do combo muda.
    expect(await (await patch(combo.id, { priceCents: 150 })).json()).toMatchObject({
      priceCents: 150,
    });
  });

  it('reordena as opções; criar põe no fim', async () => {
    const s = await optionStore();
    const first = await s.createOptionItem(s.extras.id, { name: 'A', priceCents: 1 });
    const second = await s.createOptionItem(s.extras.id, { name: 'B', priceCents: 1 });
    const third = await s.createOptionItem(s.extras.id, { name: 'C', priceCents: 1 });

    const res = await s.send('PUT', `${G}/${s.extras.id}/items/order`, {
      ids: [third.id, first.id, second.id],
    });

    expect(((await res.json()) as MenuOptionItem[]).map((i) => i.name)).toEqual(['C', 'A', 'B']);
    expect([first.sort, second.sort, third.sort]).toEqual([0, 1, 2]);
    const wrong = await s.send('PUT', `${G}/${s.extras.id}/items/order`, { ids: [first.id] });
    expect(await rejected(wrong)).toEqual({ status: 422, code: 'order_mismatch' });
    const missing = await s.send('PUT', `${G}/${newId()}/items/order`, { ids: [first.id] });
    expect((await rejected(missing)).status).toBe(404);
  });
});

describe('mínimo atendível', () => {
  it('subir o mínimo para 3 com 2 opções ativas → 422, com os detalhes', async () => {
    const s = await menuStaffSetup();
    const groupId = await seedDirect(s.tenantId, { minSelect: 2, maxSelect: 3 }, [
      { active: true },
      { active: true },
    ]);

    const res = await s.send('PATCH', `${G}/${groupId}`, {
      version: 1,
      minSelect: 3,
      maxSelect: 3,
    });

    const error = await errorOf(res);
    expect({ status: error.status, code: error.code }).toEqual(UNSATISFIABLE);
    expect(error.details).toEqual([
      { path: 'minSelect', issue: '3' },
      { path: 'activeItems', issue: '2' },
    ]);
    expect((await groupOf(s.tenantId, groupId)).minSelect).toBe(2);
  });

  it('desativar a única opção ativa de um grupo com mínimo 1 → aceito (o grupo some da loja)', async () => {
    const s = await menuStaffSetup();
    const group = await s.createOptionGroup({ name: 'Molhos', minSelect: 0, maxSelect: 1 });
    const item = await s.createOptionItem(group.id, { name: 'Cheddar', priceCents: 300 });
    await s.send('PATCH', `${G}/${group.id}`, { version: 1, minSelect: 1, maxSelect: 1 });

    const res = await s.send('PATCH', `/staff/menu/option-items/${item.id}`, {
      version: 1,
      active: false,
    });

    expect(res.status).toBe(200);
  });

  it('mínimo 2 e duas opções ativas: desativar uma → 422', async () => {
    const s = await menuStaffSetup();
    const groupId = await seedDirect(s.tenantId, { minSelect: 2, maxSelect: 3 }, [
      { active: true },
      { active: true },
    ]);
    const [item] = (await groupOf(s.tenantId, groupId)).items;

    const res = await s.send('PATCH', `/staff/menu/option-items/${item!.id}`, {
      version: 1,
      active: false,
    });

    expect(await rejected(res)).toEqual(UNSATISFIABLE);
  });

  it('mínimo 2 e nenhuma opção: criar a primeira → 422', async () => {
    const s = await menuStaffSetup();
    const group = await s.createOptionGroup({ name: 'Molhos', minSelect: 2, maxSelect: 2 });

    const res = await s.send('POST', `${G}/${group.id}/items`, {
      name: 'Cheddar',
      priceCents: 300,
    });

    expect(await rejected(res)).toEqual(UNSATISFIABLE);
  });

  it('grupo quebrado no banco: renomear e baixar o mínimo → aceitos', async () => {
    const s = await menuStaffSetup();
    const groupId = await seedDirect(s.tenantId, { minSelect: 3, maxSelect: 3 }, [
      { active: true },
    ]);

    const renamed = await s.send('PATCH', `${G}/${groupId}`, { version: 1, name: 'Consertado' });
    const lowered = await s.send('PATCH', `${G}/${groupId}`, {
      version: 2,
      minSelect: 1,
      maxSelect: 3,
    });

    expect([renamed.status, lowered.status]).toEqual([200, 200]);
    expect(await groupOf(s.tenantId, groupId)).toMatchObject({ name: 'Consertado', minSelect: 1 });
  });

  it('reativar um grupo cujas opções ativas são menos que o mínimo → 422', async () => {
    const s = await menuStaffSetup();
    const groupId = await seedDirect(s.tenantId, { minSelect: 2, maxSelect: 3, active: false }, [
      { active: true },
    ]);

    const res = await s.send('PATCH', `${G}/${groupId}`, { version: 1, active: true });

    expect(await rejected(res)).toEqual(UNSATISFIABLE);
  });
});

describe('ativar tamanho com opção de grade', () => {
  it('a opção sem preço no tamanho novo aparece nas pendências, e ativa depois de preencher', async () => {
    const s = await optionStore();
    const item = await s.createOptionItem(s.borda.id, { name: 'Catupiry', prices: s.prices(800) });
    const big = await s.createSize(s.grid.id, 'Gigante');

    const blocked = await s.send('PATCH', `/staff/menu/sizes/${big.id}`, {
      version: big.version,
      active: true,
    });
    await s.send('PATCH', `/staff/menu/option-items/${item.id}`, {
      version: 1,
      prices: [...s.prices(800), { sizeId: big.id, priceCents: 1400 }],
    });
    const ok = await s.send('PATCH', `/staff/menu/sizes/${big.id}`, {
      version: big.version,
      active: true,
    });

    const error = await errorOf(blocked);
    expect(error).toMatchObject({ status: 422, code: 'prices_incomplete' });
    expect(error.details).toEqual([{ path: 'itemId', issue: item.id }]);
    expect(ok.status).toBe(200);
  });
});

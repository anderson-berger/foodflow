// Grupos, opções e ligação no admin de produtos (spec 004, D5; 14.2: A14, A19, A20, G1 a G7, L1 a L4).
import type { Product, ProductOptionGroup, ProductOptionItem } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { newId } from '../../../platform/ids.js';
import { insertProductCatalog } from '../product-catalog.repository.js';
import {
  catalogOf,
  errorOf,
  fullProductCatalogOf,
  inTenant,
  postQuote,
  productStaffSetup,
  staffProductOf,
  type ProductSend,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const P = '/staff/products';

const rejected = async (res: Response) => {
  const { status, code } = await errorOf(res);
  return { status, code };
};

const UNSATISFIABLE = { status: 422, code: 'option_group_unsatisfiable' };

/** Uma loja sem produtos, com o dono logado. */
const emptyStore = () => productStaffSetup('owner', null);

async function newGroup(send: ProductSend, minSelect: number, maxSelect: number, name = 'Molhos') {
  const res = await send('POST', `${P}/option-groups`, { name, minSelect, maxSelect });
  expect(res.status).toBe(201);
  return (await res.json()) as ProductOptionGroup;
}

async function newItem(send: ProductSend, groupId: string, name = 'Cheddar') {
  const res = await send('POST', `${P}/option-groups/${groupId}/items`, { name, priceCents: 300 });
  expect(res.status).toBe(201);
  return (await res.json()) as ProductOptionItem;
}

/** Grava direto no banco, sem passar pela D5: é o que deixa um grupo "já quebrado". */
async function seedDirect(
  tenantId: string,
  group: { minSelect: number; maxSelect: number; active?: boolean },
  items: { active: boolean }[],
) {
  const groupId = newId();
  await inTenant(tenantId, (tx) =>
    insertProductCatalog(tx, {
      categories: [],
      products: [],
      variants: [],
      links: [],
      optionGroups: [{ id: groupId, name: 'Direto', ...group }],
      optionItems: items.map(({ active }, sort) => ({
        id: newId(),
        groupId,
        name: `Opção ${sort}`,
        priceCents: 100,
        sort,
        active,
      })),
    }),
  );
  return groupId;
}

const groupOf = async (tenantId: string, id: string) =>
  (await fullProductCatalogOf(tenantId)).optionGroups.find((g) => g.id === id)!;

/** Cria uma categoria e o X-Bacon (uma variação ativa). */
async function newBacon(send: ProductSend) {
  const category = await send('POST', `${P}/categories`, { name: 'Lanches' });
  const { id: categoryId } = (await category.json()) as { id: string };
  const res = await send('POST', `${P}/products`, {
    categoryId,
    name: 'X-Bacon',
    variants: [{ name: 'Único', priceCents: 2500 }],
  });
  expect(res.status).toBe(201);
  return (await res.json()) as Product;
}

describe('D5: a trava do grupo', () => {
  it('A14: subir o mínimo para 3 com 2 opções ativas → 422, com os detalhes', async () => {
    const { send, tenantId } = await emptyStore();
    const groupId = await seedDirect(tenantId, { minSelect: 2, maxSelect: 3 }, [
      { active: true },
      { active: true },
    ]);

    const res = await send('PATCH', `${P}/option-groups/${groupId}`, {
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
    expect((await groupOf(tenantId, groupId)).minSelect).toBe(2);
  });

  it('G1: criar um grupo e duas opções → 201, e as opções vão para o fim com sort 0 e 1', async () => {
    const { send } = await emptyStore();

    const group = await newGroup(send, 0, 2);
    const first = await newItem(send, group.id, 'Cheddar');
    const second = await newItem(send, group.id, 'Bacon');

    expect(group).toMatchObject({ items: [], active: true, version: 1, sort: 0 });
    expect([first.sort, second.sort]).toEqual([0, 1]);
    expect([first.groupId, first.active, first.version]).toEqual([group.id, true, 1]);
  });

  it('G2: desativar a única opção ativa de um grupo com mínimo 1 → aceito, e o grupo sai da loja', async () => {
    const { send, host } = await emptyStore();
    const group = await newGroup(send, 1, 1);
    const item = await newItem(send, group.id);
    const bacon = await newBacon(send);
    await send('PUT', `${P}/products/${bacon.id}/option-groups`, { groupIds: [group.id] });
    expect((await catalogOf(host)).optionGroups).toHaveLength(1);

    const res = await send('PATCH', `${P}/option-items/${item.id}`, { version: 1, active: false });

    expect(res.status).toBe(200);
    expect(((await res.json()) as ProductOptionItem).active).toBe(false);
    expect((await catalogOf(host)).optionGroups).toEqual([]);
  });

  it('G3: mínimo 2 e duas opções ativas: desativar uma → 422', async () => {
    const { send, tenantId } = await emptyStore();
    const groupId = await seedDirect(tenantId, { minSelect: 2, maxSelect: 3 }, [
      { active: true },
      { active: true },
    ]);
    const [item] = (await groupOf(tenantId, groupId)).items;

    const res = await send('PATCH', `${P}/option-items/${item!.id}`, { version: 1, active: false });

    expect(await rejected(res)).toEqual(UNSATISFIABLE);
  });

  it('G4: mínimo 2 e nenhuma opção: criar a primeira → 422', async () => {
    const { send } = await emptyStore();
    const group = await newGroup(send, 2, 2);

    const res = await send('POST', `${P}/option-groups/${group.id}/items`, {
      name: 'Cheddar',
      priceCents: 300,
    });

    expect(await rejected(res)).toEqual(UNSATISFIABLE);
  });

  it('G5: grupo quebrado no banco: renomear e baixar o mínimo → aceitos', async () => {
    const { send, tenantId } = await emptyStore();
    const groupId = await seedDirect(tenantId, { minSelect: 3, maxSelect: 3 }, [{ active: true }]);

    const renamed = await send('PATCH', `${P}/option-groups/${groupId}`, {
      version: 1,
      name: 'Consertado',
    });
    const lowered = await send('PATCH', `${P}/option-groups/${groupId}`, {
      version: 2,
      minSelect: 1,
      maxSelect: 3,
    });

    expect([renamed.status, lowered.status]).toEqual([200, 200]);
    expect(await groupOf(tenantId, groupId)).toMatchObject({ name: 'Consertado', minSelect: 1 });
  });

  it('G6: reativar um grupo cujas opções ativas são menos que o mínimo → 422', async () => {
    const { send, tenantId } = await emptyStore();
    const groupId = await seedDirect(tenantId, { minSelect: 2, maxSelect: 3, active: false }, [
      { active: true },
    ]);

    const res = await send('PATCH', `${P}/option-groups/${groupId}`, { version: 1, active: true });

    expect(await rejected(res)).toEqual(UNSATISFIABLE);
  });

  it('G7: a 201ª opção do tenant, somando os grupos → 422 catalog_limit_reached', async () => {
    const { send, tenantId } = await emptyStore();
    const groupId = await seedDirect(
      tenantId,
      { minSelect: 0, maxSelect: 20 },
      Array.from({ length: 200 }, () => ({ active: true })),
    );
    const other = await newGroup(send, 0, 1);

    const inFull = await send('POST', `${P}/option-groups/${groupId}/items`, {
      name: 'A mais',
      priceCents: 100,
    });
    const inOther = await send('POST', `${P}/option-groups/${other.id}/items`, {
      name: 'A mais',
      priceCents: 100,
    });

    for (const res of [inFull, inOther]) {
      expect(await rejected(res)).toEqual({ status: 422, code: 'catalog_limit_reached' });
    }
  });

  it('o limite de 200 grupos vale, e a 201ª criação é recusada', async () => {
    const { send, tenantId } = await emptyStore();
    await inTenant(tenantId, (tx) =>
      insertProductCatalog(tx, {
        categories: [],
        products: [],
        variants: [],
        links: [],
        optionItems: [],
        optionGroups: Array.from({ length: 200 }, (_, sort) => ({
          id: newId(),
          name: `G${sort}`,
          minSelect: 0,
          maxSelect: 1,
          sort,
        })),
      }),
    );

    const res = await send('POST', `${P}/option-groups`, {
      name: 'A mais',
      minSelect: 0,
      maxSelect: 1,
    });

    expect(await rejected(res)).toEqual({ status: 422, code: 'catalog_limit_reached' });
  });
});

describe('ligação produto–grupo', () => {
  it('L1: ligar dois grupos, numa ordem → o Product e o catálogo público trazem essa ordem', async () => {
    const { send, host } = await emptyStore();
    const first = await newGroup(send, 0, 1, 'Molhos');
    const second = await newGroup(send, 0, 1, 'Extras');
    await newItem(send, first.id, 'Cheddar');
    await newItem(send, second.id, 'Ovo');
    const bacon = await newBacon(send);

    const res = await send('PUT', `${P}/products/${bacon.id}/option-groups`, {
      groupIds: [second.id, first.id],
    });

    expect(res.status).toBe(200);
    const linked = (await res.json()) as Product;
    expect(linked.optionGroupIds).toEqual([second.id, first.id]);
    expect(linked.version).toBe(bacon.version);
    const publicBacon = (await catalogOf(host)).categories
      .flatMap((c) => c.products)
      .find((p) => p.name === 'X-Bacon')!;
    expect(publicBacon.optionGroupIds).toEqual([second.id, first.id]);
  });

  it('L2: ligar de novo com a lista vazia → nada ligado, e o grupo some do público', async () => {
    const { send, host, tenantId } = await emptyStore();
    const group = await newGroup(send, 0, 1);
    await newItem(send, group.id);
    const bacon = await newBacon(send);
    await send('PUT', `${P}/products/${bacon.id}/option-groups`, { groupIds: [group.id] });
    expect((await catalogOf(host)).optionGroups.map((g) => g.id)).toEqual([group.id]);

    const res = await send('PUT', `${P}/products/${bacon.id}/option-groups`, { groupIds: [] });

    expect(res.status).toBe(200);
    expect(((await res.json()) as Product).optionGroupIds).toEqual([]);
    expect((await catalogOf(host)).optionGroups).toEqual([]);
    const stored = staffProductOf(await fullProductCatalogOf(tenantId), 'X-Bacon');
    expect(stored.optionGroupIds).toEqual([]);
  });

  it('L3: ligar um grupo inativo → aceito, mas não aparece na loja', async () => {
    const { send, host } = await emptyStore();
    const group = await newGroup(send, 0, 1);
    await newItem(send, group.id);
    await send('PATCH', `${P}/option-groups/${group.id}`, { version: 1, active: false });
    const bacon = await newBacon(send);

    const res = await send('PUT', `${P}/products/${bacon.id}/option-groups`, {
      groupIds: [group.id],
    });

    expect(res.status).toBe(200);
    expect(((await res.json()) as Product).optionGroupIds).toEqual([group.id]);
    const catalog = await catalogOf(host);
    expect(catalog.optionGroups).toEqual([]);
    const publicBacon = catalog.categories.flatMap((c) => c.products)[0]!;
    expect(publicBacon.optionGroupIds).toEqual([]);
  });

  it('L4: a cotação de um produto com grupo de mínimo 1, sem a escolha → 422 option_group_min_not_met', async () => {
    const { send, host } = await emptyStore();
    const group = await newGroup(send, 1, 1);
    await newItem(send, group.id);
    const bacon = await newBacon(send);
    await send('PUT', `${P}/products/${bacon.id}/option-groups`, { groupIds: [group.id] });

    const res = await postQuote(host, {
      productId: bacon.id,
      variantId: bacon.variants[0]!.id,
      quantity: 1,
    });

    expect(await rejected(res)).toEqual({ status: 422, code: 'option_group_min_not_met' });
  });

  it('A19: ligar 11 grupos → 400', async () => {
    const { send } = await emptyStore();
    const bacon = await newBacon(send);

    const res = await send('PUT', `${P}/products/${bacon.id}/option-groups`, {
      groupIds: Array.from({ length: 11 }, () => newId()),
    });

    expect(res.status).toBe(400);
  });

  it('A20: ligar um grupo de outro tenant → 422 option_group_not_found, e nada muda', async () => {
    const a = await emptyStore();
    const b = await emptyStore();
    const own = await newGroup(a.send, 0, 1);
    const foreign = await newGroup(b.send, 0, 1);
    const bacon = await newBacon(a.send);
    await a.send('PUT', `${P}/products/${bacon.id}/option-groups`, { groupIds: [own.id] });

    const res = await a.send('PUT', `${P}/products/${bacon.id}/option-groups`, {
      groupIds: [own.id, foreign.id],
    });

    expect(await rejected(res)).toEqual({ status: 422, code: 'option_group_not_found' });
    const stored = staffProductOf(await fullProductCatalogOf(a.tenantId), 'X-Bacon');
    expect(stored.optionGroupIds).toEqual([own.id]);
  });

  it('produto que não existe → 404', async () => {
    const { send } = await emptyStore();

    const res = await send('PUT', `${P}/products/${newId()}/option-groups`, { groupIds: [] });

    expect(await rejected(res)).toEqual({ status: 404, code: 'not_found' });
  });
});

describe('edição', () => {
  it('opção em grupo que não existe → 404', async () => {
    const { send } = await emptyStore();

    const res = await send('POST', `${P}/option-groups/${newId()}/items`, {
      name: 'X',
      priceCents: 100,
    });

    expect(await rejected(res)).toEqual({ status: 404, code: 'not_found' });
  });

  it('versão antiga → 409, e o PATCH só de nome ou preço sobe o version', async () => {
    const { send } = await emptyStore();
    const group = await newGroup(send, 0, 1);
    const item = await newItem(send, group.id);

    const price = await send('PATCH', `${P}/option-items/${item.id}`, {
      version: 1,
      priceCents: 450,
    });
    const stale = await send('PATCH', `${P}/option-items/${item.id}`, {
      version: 1,
      name: 'Velha',
    });
    const staleGroup = await send('PATCH', `${P}/option-groups/${group.id}`, {
      version: 9,
      active: false,
    });

    expect(await price.json()).toMatchObject({ priceCents: 450, version: 2 });
    expect(await rejected(stale)).toEqual({ status: 409, code: 'version_conflict' });
    expect(await rejected(staleGroup)).toEqual({ status: 409, code: 'version_conflict' });
  });
});

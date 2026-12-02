// Ordem do admin de produtos (spec 004, D10; 14.2: A16, A17, O1 a O3).
import type {
  Product,
  ProductCategory,
  ProductOptionGroup,
  ProductOptionItem,
  ProductVariant,
} from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { newId } from '../../../platform/ids.js';
import {
  catalogOf,
  errorOf,
  fullProductCatalogOf,
  productStaffSetup,
  staffCategoryOf,
  staffProductOf,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const P = '/staff/products';

const rejected = async (res: Response) => {
  const { status, code } = await errorOf(res);
  return { status, code };
};

describe('categorias', () => {
  it('A16: um id a menos, um a mais ou de outro tenant → 422 order_mismatch', async () => {
    const a = await productStaffSetup();
    const b = await productStaffSetup();
    const ids = (await fullProductCatalogOf(a.tenantId)).categories.map((c) => c.id);
    const foreign = (await fullProductCatalogOf(b.tenantId)).categories[0]!.id;

    const fewer = await a.send('PUT', `${P}/categories/order`, { ids: ids.slice(1) });
    const more = await a.send('PUT', `${P}/categories/order`, { ids: [...ids, newId()] });
    const other = await a.send('PUT', `${P}/categories/order`, { ids: [ids[0], foreign] });

    for (const res of [fewer, more, other]) {
      expect(await rejected(res)).toEqual({ status: 422, code: 'order_mismatch' });
    }
  });

  it('A17: inverter as duas categorias grava sort = posição e não mexe no version', async () => {
    const setup = await productStaffSetup();
    const before = await fullProductCatalogOf(setup.tenantId);
    const [refri, sobremesas] = before.categories;

    const res = await setup.send('PUT', `${P}/categories/order`, {
      ids: [sobremesas!.id, refri!.id],
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as ProductCategory[];
    expect(body.map((c) => [c.name, c.sort, c.version])).toEqual([
      ['Sobremesas', 0, 1],
      ['Refrigerantes', 1, 1],
    ]);
    const after = await fullProductCatalogOf(setup.tenantId);
    expect(after.categories.map((c) => c.name)).toEqual(['Sobremesas', 'Refrigerantes']);
    expect(after.categories.every((c) => c.version === 1)).toBe(true);
    const publicCatalog = await catalogOf(setup.host);
    expect(publicCatalog.categories.map((c) => c.name)).toEqual(['Sobremesas', 'Refrigerantes']);
  });

  it('o updated_at muda e o resto do registro fica igual', async () => {
    const setup = await productStaffSetup();
    const before = await fullProductCatalogOf(setup.tenantId);
    const ids = before.categories.map((c) => c.id).reverse();

    await setup.send('PUT', `${P}/categories/order`, { ids });

    const after = await fullProductCatalogOf(setup.tenantId);
    const first = after.categories[0]!;
    const original = before.categories.find((c) => c.id === first.id)!;
    expect(first.name).toBe(original.name);
    expect(first.createdAt).toBe(original.createdAt);
    expect(new Date(first.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(original.updatedAt).getTime(),
    );
  });
});

describe('produtos e variações', () => {
  it('O1: reordenar os produtos de Refrigerantes e as variações da Coca-Cola', async () => {
    const setup = await productStaffSetup();
    const before = await fullProductCatalogOf(setup.tenantId);
    const refri = staffCategoryOf(before, 'Refrigerantes');
    const coca = staffProductOf(before, 'Coca-Cola');
    const guarana = staffProductOf(before, 'Guaraná');

    const products = await setup.send('PUT', `${P}/categories/${refri.id}/products/order`, {
      ids: [guarana.id, coca.id],
    });
    const variants = await setup.send('PUT', `${P}/products/${coca.id}/variants/order`, {
      ids: coca.variants.map((v) => v.id).reverse(),
    });

    expect(products.status).toBe(200);
    expect(((await products.json()) as Product[]).map((p) => [p.name, p.sort, p.version])).toEqual([
      ['Guaraná', 0, 1],
      ['Coca-Cola', 1, 1],
    ]);
    expect(variants.status).toBe(200);
    expect(
      ((await variants.json()) as ProductVariant[]).map((v) => [v.name, v.sort, v.version]),
    ).toEqual([
      ['2 L', 0, 1],
      ['Lata 350 ml', 1, 1],
    ]);
    const publicCatalog = await catalogOf(setup.host);
    const refriPublic = publicCatalog.categories.find((c) => c.id === refri.id)!;
    expect(refriPublic.products.map((p) => p.name)).toEqual(['Guaraná', 'Coca-Cola']);
    expect(refriPublic.products[1]!.variants.map((v) => v.name)).toEqual(['2 L', 'Lata 350 ml']);
  });

  it('id de produto que falta ou de outra categoria → 422 order_mismatch', async () => {
    const setup = await productStaffSetup();
    const before = await fullProductCatalogOf(setup.tenantId);
    const refri = staffCategoryOf(before, 'Refrigerantes');
    const coca = staffProductOf(before, 'Coca-Cola');
    const pudim = staffProductOf(before, 'Pudim');

    const fewer = await setup.send('PUT', `${P}/categories/${refri.id}/products/order`, {
      ids: [coca.id],
    });
    const wrongCategory = await setup.send('PUT', `${P}/categories/${refri.id}/products/order`, {
      ids: [coca.id, pudim.id],
    });

    for (const res of [fewer, wrongCategory]) {
      expect(await rejected(res)).toEqual({ status: 422, code: 'order_mismatch' });
    }
  });

  it('O2: ordem dos produtos de uma categoria inexistente → 404', async () => {
    const { send } = await productStaffSetup();

    const res = await send('PUT', `${P}/categories/${newId()}/products/order`, { ids: [newId()] });

    expect(await rejected(res)).toEqual({ status: 404, code: 'not_found' });
  });

  it('ordem das variações de um produto inexistente → 404', async () => {
    const { send } = await productStaffSetup();

    const res = await send('PUT', `${P}/products/${newId()}/variants/order`, { ids: [newId()] });

    expect(await rejected(res)).toEqual({ status: 404, code: 'not_found' });
  });

  it('O3: ids com repetição → 400', async () => {
    const setup = await productStaffSetup();
    const [first] = (await fullProductCatalogOf(setup.tenantId)).categories;

    const res = await setup.send('PUT', `${P}/categories/order`, { ids: [first!.id, first!.id] });

    expect(res.status).toBe(400);
  });
});

describe('grupos e opções', () => {
  it('O4: reordenar os grupos e as opções da Calda extra', async () => {
    const setup = await productStaffSetup();
    const created = await setup.send('POST', `${P}/option-groups`, {
      name: 'Molhos',
      minSelect: 0,
      maxSelect: 1,
    });
    const molhos = (await created.json()) as ProductOptionGroup;
    const [calda] = (await fullProductCatalogOf(setup.tenantId)).optionGroups;

    const groups = await setup.send('PUT', `${P}/option-groups/order`, {
      ids: [molhos.id, calda!.id],
    });
    const items = await setup.send('PUT', `${P}/option-groups/${calda!.id}/items/order`, {
      ids: calda!.items.map((i) => i.id).reverse(),
    });

    expect(groups.status).toBe(200);
    expect(
      ((await groups.json()) as ProductOptionGroup[]).map((g) => [g.name, g.sort, g.version]),
    ).toEqual([
      ['Molhos', 0, 1],
      ['Calda extra', 1, 1],
    ]);
    expect(items.status).toBe(200);
    expect(
      ((await items.json()) as ProductOptionItem[]).map((i) => [i.name, i.sort, i.version]),
    ).toEqual([
      ['Caramelo', 0, 1],
      ['Chocolate', 1, 1],
    ]);
    const publicGroup = (await catalogOf(setup.host)).optionGroups[0]!;
    expect(publicGroup.items.map((i) => i.name)).toEqual(['Caramelo', 'Chocolate']);
  });

  it('O5: ordem das opções de um grupo inexistente → 404', async () => {
    const { send } = await productStaffSetup();

    const res = await send('PUT', `${P}/option-groups/${newId()}/items/order`, { ids: [newId()] });

    expect(await rejected(res)).toEqual({ status: 404, code: 'not_found' });
  });

  it('O6: reordenar opções com uma opção de outro grupo → 422 order_mismatch', async () => {
    const setup = await productStaffSetup();
    const created = await setup.send('POST', `${P}/option-groups`, {
      name: 'Molhos',
      minSelect: 0,
      maxSelect: 1,
    });
    const molhos = (await created.json()) as ProductOptionGroup;
    const item = await setup.send('POST', `${P}/option-groups/${molhos.id}/items`, {
      name: 'Cheddar',
      priceCents: 300,
    });
    const foreignItem = (await item.json()) as ProductOptionItem;
    const [calda] = (await fullProductCatalogOf(setup.tenantId)).optionGroups.filter(
      (g) => g.name === 'Calda extra',
    );

    const res = await setup.send('PUT', `${P}/option-groups/${calda!.id}/items/order`, {
      ids: [calda!.items[0]!.id, foreignItem.id],
    });

    expect(await rejected(res)).toEqual({ status: 422, code: 'order_mismatch' });
  });
});

// Admin de produtos: criação, edição, limites e D2 (spec 004, 14.2: A9 a A13, A18, P1 a P5).
import type { Product, ProductCategory, ProductVariant } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { newId } from '../../../platform/ids.js';
import {
  catalogOf,
  errorOf,
  fullProductCatalogOf,
  inTenant,
  productStaffSetup,
  staffCategoryOf,
  staffProductOf,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const P = '/staff/products';

type Setup = Awaited<ReturnType<typeof productStaffSetup>>;

/** Os dados do seed lidos do banco: o que cada teste precisa para montar a chamada. */
async function seeded(setup: Setup) {
  const catalog = await fullProductCatalogOf(setup.tenantId);
  return {
    catalog,
    refri: staffCategoryOf(catalog, 'Refrigerantes'),
    sobremesas: staffCategoryOf(catalog, 'Sobremesas'),
    coca: staffProductOf(catalog, 'Coca-Cola'),
    guarana: staffProductOf(catalog, 'Guaraná'),
    pudim: staffProductOf(catalog, 'Pudim'),
  };
}

const rejected = async (res: Response) => {
  const { status, code } = await errorOf(res);
  return { status, code };
};

describe('criar', () => {
  it('P1: categoria e produto com duas variações, no fim das listas', async () => {
    const setup = await productStaffSetup();
    const { send } = setup;

    const created = await send('POST', `${P}/categories`, { name: '  Cervejas ' });
    expect(created.status).toBe(201);
    const category = (await created.json()) as ProductCategory;
    expect(category).toMatchObject({ name: 'Cervejas', sort: 2, active: true, version: 1 });

    const res = await send('POST', `${P}/products`, {
      categoryId: category.id,
      name: 'Pilsen',
      variants: [
        { name: 'Long neck', priceCents: 900 },
        { name: 'Litrão', priceCents: 1800 },
      ],
    });
    expect(res.status).toBe(201);
    const product = (await res.json()) as Product;
    expect(product).toMatchObject({
      name: 'Pilsen',
      description: '',
      featured: false,
      active: true,
      sort: 0,
      version: 1,
      optionGroupIds: [],
    });
    expect(product.variants.map((v) => [v.name, v.sort, v.active, v.priceCents])).toEqual([
      ['Long neck', 0, true, 900],
      ['Litrão', 1, true, 1800],
    ]);

    // Um segundo produto na mesma categoria vai para o fim.
    const second = await send('POST', `${P}/products`, {
      categoryId: category.id,
      name: 'Stout',
      variants: [{ name: 'Long neck', priceCents: 1100 }],
    });
    expect(((await second.json()) as Product).sort).toBe(1);
  });

  it('P3: o produto criado aparece no catálogo público, com as duas variações', async () => {
    const setup = await productStaffSetup();
    const { refri } = await seeded(setup);

    await setup.send('POST', `${P}/products`, {
      categoryId: refri.id,
      name: 'Fanta',
      variants: [
        { name: 'Lata', priceCents: 500 },
        { name: '2 L', priceCents: 1100 },
      ],
    });

    const publicCatalog = await catalogOf(setup.host);
    const products = publicCatalog.categories.find((c) => c.id === refri.id)!.products;
    expect(products.map((p) => p.name)).toEqual(['Coca-Cola', 'Guaraná', 'Fanta']);
    expect(products[2]!.variants.map((v) => v.name)).toEqual(['Lata', '2 L']);
  });

  it('A9: produto sem variações → 400', async () => {
    const setup = await productStaffSetup();
    const { refri } = await seeded(setup);

    const res = await setup.send('POST', `${P}/products`, {
      categoryId: refri.id,
      name: 'Vazio',
      variants: [],
    });

    expect(res.status).toBe(400);
  });

  it('A13: categoryId de outro tenant no POST e no PATCH → 422 category_not_found', async () => {
    const a = await productStaffSetup();
    const b = await productStaffSetup();
    const { refri: foreign } = await seeded(b);
    const { guarana } = await seeded(a);

    const post = await a.send('POST', `${P}/products`, {
      categoryId: foreign.id,
      name: 'Intruso',
      variants: [{ name: 'Único', priceCents: 100 }],
    });
    const patch = await a.send('PATCH', `${P}/products/${guarana.id}`, {
      version: guarana.version,
      categoryId: foreign.id,
    });

    expect(await rejected(post)).toEqual({ status: 422, code: 'category_not_found' });
    expect(await rejected(patch)).toEqual({ status: 422, code: 'category_not_found' });
  });

  it('A11: a 11ª variação → 422 catalog_limit_reached', async () => {
    const setup = await productStaffSetup();
    const { pudim } = await seeded(setup);

    for (let n = 2; n <= 10; n += 1) {
      const res = await setup.send('POST', `${P}/products/${pudim.id}/variants`, {
        name: `Tamanho ${n}`,
        priceCents: 100 * n,
      });
      expect(res.status).toBe(201);
    }
    const res = await setup.send('POST', `${P}/products/${pudim.id}/variants`, {
      name: 'Tamanho 11',
      priceCents: 1100,
    });

    expect(await rejected(res)).toEqual({ status: 422, code: 'catalog_limit_reached' });
  });

  it('A12: o 201º produto → 422 catalog_limit_reached', async () => {
    const setup = await productStaffSetup();
    const { refri, catalog } = await seeded(setup);
    await inTenant(setup.tenantId, async (tx) => {
      const rows = Array.from({ length: 200 - catalog.products.length }, (_, n) => ({
        tenantId: setup.tenantId,
        id: newId(),
        categoryId: refri.id,
        name: `Item ${n}`,
        sort: 10 + n,
      }));
      await tx.insertInto('products').values(rows).execute();
    });

    const res = await setup.send('POST', `${P}/products`, {
      categoryId: refri.id,
      name: 'Excedente',
      variants: [{ name: 'Único', priceCents: 100 }],
    });

    expect(await rejected(res)).toEqual({ status: 422, code: 'catalog_limit_reached' });
  });

  it('A12b: a 201ª categoria → 422 catalog_limit_reached', async () => {
    const setup = await productStaffSetup();
    await inTenant(setup.tenantId, async (tx) => {
      const rows = Array.from({ length: 198 }, (_, n) => ({
        tenantId: setup.tenantId,
        id: newId(),
        name: `Categoria ${n}`,
        sort: 10 + n,
      }));
      await tx.insertInto('productCategories').values(rows).execute();
    });

    const res = await setup.send('POST', `${P}/categories`, { name: 'Excedente' });

    expect(await rejected(res)).toEqual({ status: 422, code: 'catalog_limit_reached' });
  });

  it('P4: criar uma variação não muda o version do produto', async () => {
    const setup = await productStaffSetup();
    const { pudim } = await seeded(setup);

    const res = await setup.send('POST', `${P}/products/${pudim.id}/variants`, {
      name: 'Inteiro',
      priceCents: 6000,
    });

    expect(res.status).toBe(201);
    expect(((await res.json()) as ProductVariant).sort).toBe(1);
    const after = staffProductOf(await fullProductCatalogOf(setup.tenantId), 'Pudim');
    expect(after.version).toBe(pudim.version);
    expect(after.variants).toHaveLength(2);
  });

  it('variação em produto inexistente → 404', async () => {
    const { send } = await productStaffSetup();

    const res = await send('POST', `${P}/products/${newId()}/variants`, {
      name: 'Nada',
      priceCents: 100,
    });

    expect(await rejected(res)).toEqual({ status: 404, code: 'not_found' });
  });
});

describe('editar', () => {
  it('P2: trocar o Guaraná de categoria → fim da nova, e a antiga não muda de ordem', async () => {
    const setup = await productStaffSetup();
    const { guarana, coca, pudim, sobremesas } = await seeded(setup);

    const res = await setup.send('PATCH', `${P}/products/${guarana.id}`, {
      version: guarana.version,
      categoryId: sobremesas.id,
    });

    expect(res.status).toBe(200);
    const moved = (await res.json()) as Product;
    expect(moved).toMatchObject({ categoryId: sobremesas.id, sort: pudim.sort + 1, version: 2 });
    const after = await fullProductCatalogOf(setup.tenantId);
    expect(staffProductOf(after, 'Coca-Cola').sort).toBe(coca.sort);
    expect(staffProductOf(after, 'Pudim').sort).toBe(pudim.sort);
    expect(after.products.map((p) => p.name)).toEqual(['Coca-Cola', 'Pudim', 'Guaraná']);
  });

  it('muda nome, descrição e destaque, e devolve o produto inteiro', async () => {
    const setup = await productStaffSetup();
    const { guarana } = await seeded(setup);

    const res = await setup.send('PATCH', `${P}/products/${guarana.id}`, {
      version: guarana.version,
      name: 'Guaraná Antarctica',
      description: ' Gelado ',
      featured: true,
    });

    const product = (await res.json()) as Product;
    expect(product).toMatchObject({
      name: 'Guaraná Antarctica',
      description: 'Gelado',
      featured: true,
      version: 2,
    });
    expect(product.variants).toHaveLength(2);
  });

  it('desativar a categoria não mexe nos produtos dela', async () => {
    const setup = await productStaffSetup();
    const { refri } = await seeded(setup);

    const res = await setup.send('PATCH', `${P}/categories/${refri.id}`, {
      version: refri.version,
      active: false,
    });

    expect(res.status).toBe(200);
    const after = await fullProductCatalogOf(setup.tenantId);
    expect(after.categories.find((c) => c.id === refri.id)).toMatchObject({
      active: false,
      version: 2,
    });
    expect(after.products.filter((p) => p.categoryId === refri.id).every((p) => p.active)).toBe(
      true,
    );
  });

  it('A10: desativar a única variação ativa do Pudim → 422; com o produto inativo, aceita', async () => {
    const setup = await productStaffSetup();
    const { pudim } = await seeded(setup);
    const fatia = pudim.variants[0]!;

    const refused = await setup.send('PATCH', `${P}/variants/${fatia.id}`, {
      version: fatia.version,
      active: false,
    });
    expect(await rejected(refused)).toEqual({ status: 422, code: 'product_without_variant' });

    const off = await setup.send('PATCH', `${P}/products/${pudim.id}`, {
      version: pudim.version,
      active: false,
    });
    expect(off.status).toBe(200);
    const accepted = await setup.send('PATCH', `${P}/variants/${fatia.id}`, {
      version: fatia.version,
      active: false,
    });
    expect(accepted.status).toBe(200);
    expect(((await accepted.json()) as ProductVariant).active).toBe(false);
  });

  it('A10b: ativar um produto inativo com todas as variações inativas → 422', async () => {
    const setup = await productStaffSetup();
    const { pudim } = await seeded(setup);
    const fatia = pudim.variants[0]!;
    await setup.send('PATCH', `${P}/products/${pudim.id}`, {
      version: pudim.version,
      active: false,
    });
    await setup.send('PATCH', `${P}/variants/${fatia.id}`, {
      version: fatia.version,
      active: false,
    });

    const res = await setup.send('PATCH', `${P}/products/${pudim.id}`, {
      version: pudim.version + 1,
      active: true,
    });

    expect(await rejected(res)).toEqual({ status: 422, code: 'product_without_variant' });
  });

  it('ativar um produto inativo com variação ativa funciona', async () => {
    const setup = await productStaffSetup();
    const { guarana } = await seeded(setup);
    await setup.send('PATCH', `${P}/products/${guarana.id}`, {
      version: guarana.version,
      active: false,
    });

    const res = await setup.send('PATCH', `${P}/products/${guarana.id}`, {
      version: guarana.version + 1,
      active: true,
    });

    expect(res.status).toBe(200);
    expect(((await res.json()) as Product).active).toBe(true);
  });

  it('P5: desativar a variação 2 L da Coca-Cola é aceito (a lata segue ativa)', async () => {
    const setup = await productStaffSetup();
    const { coca } = await seeded(setup);
    const twoLiters = coca.variants.find((v) => v.name === '2 L')!;

    const res = await setup.send('PATCH', `${P}/variants/${twoLiters.id}`, {
      version: twoLiters.version,
      active: false,
    });

    expect(res.status).toBe(200);
    expect((await res.json()) as ProductVariant).toMatchObject({ active: false, version: 2 });
  });

  it('muda nome e preço da variação, sem checar a D2', async () => {
    const setup = await productStaffSetup();
    const { pudim } = await seeded(setup);
    const fatia = pudim.variants[0]!;

    const res = await setup.send('PATCH', `${P}/variants/${fatia.id}`, {
      version: fatia.version,
      name: 'Fatia grande',
      priceCents: 1500,
    });

    expect(await res.json()).toMatchObject({ name: 'Fatia grande', priceCents: 1500, version: 2 });
  });

  it('A18: PATCH com version antigo, em categoria, produto e variação → 409', async () => {
    const setup = await productStaffSetup();
    const { refri, guarana } = await seeded(setup);
    const variant = guarana.variants[0]!;
    // Sobe o version de cada um e repete com o antigo.
    await setup.send('PATCH', `${P}/categories/${refri.id}`, { version: 1, name: 'Bebidas' });
    await setup.send('PATCH', `${P}/products/${guarana.id}`, { version: 1, name: 'Guaraná 2' });
    await setup.send('PATCH', `${P}/variants/${variant.id}`, { version: 1, name: 'Lata' });

    const stale = [
      await setup.send('PATCH', `${P}/categories/${refri.id}`, { version: 1, name: 'X' }),
      await setup.send('PATCH', `${P}/products/${guarana.id}`, { version: 1, name: 'X' }),
      await setup.send('PATCH', `${P}/variants/${variant.id}`, { version: 1, name: 'X' }),
      // Com active, o caminho é outro (relê o registro sob a trava).
      await setup.send('PATCH', `${P}/products/${guarana.id}`, { version: 1, active: false }),
      await setup.send('PATCH', `${P}/variants/${variant.id}`, { version: 1, active: false }),
    ];

    for (const res of stale) {
      expect(await rejected(res)).toEqual({ status: 409, code: 'version_conflict' });
    }
  });
});

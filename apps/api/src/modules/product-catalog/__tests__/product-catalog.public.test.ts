// Rotas públicas do catálogo de produtos (spec 004, 14.2: A1 a A6; tarefa 004/T03: P1 a P4).
import { ProductQuote } from '@foodflow/contracts';
import { quoteProduct } from '@foodflow/product-pricing';
import { sql } from 'kysely';
import { describe, expect, it } from 'vitest';
import { suspendTenant } from '../../../platform/auth/__tests__/helpers.js';
import { DEMO_PRODUCT_SEED, type ProductCatalogSeed } from '../index.js';
import {
  catalogOf,
  errorOf,
  getCatalog,
  inTenant,
  optionOf,
  postQuote,
  productOf,
  productStore,
} from './fixtures.js';

const keys = (list: object[]) => [...new Set(list.map((o) => Object.keys(o).sort().join(',')))];
const one = (name: string) => [{ name, priceCents: 1000 }];
const names = (catalog: Awaited<ReturnType<typeof catalogOf>>) =>
  catalog.categories.map((c) => [c.name, c.products.map((p) => p.name)]);

describe('visibilidade (D1)', () => {
  it('A1: produto inativo, de categoria inativa e sem variação ativa ficam fora', async () => {
    const seed: ProductCatalogSeed = {
      optionGroups: [],
      categories: [
        {
          name: 'Ativa',
          products: [
            { name: 'Visível', variants: one('Único') },
            { name: 'Inativo', active: false, variants: one('Único') },
            {
              name: 'Sem variação ativa',
              variants: [{ name: 'Velha', priceCents: 1, active: false }],
            },
          ],
        },
        {
          name: 'Inativa',
          active: false,
          products: [{ name: 'Da inativa', variants: one('Único') }],
        },
      ],
    };
    const { host } = await productStore(seed);

    expect(names(await catalogOf(host))).toEqual([['Ativa', ['Visível']]]);
  });

  it('A2: categoria cujos produtos estão todos inativos fica fora', async () => {
    const { host } = await productStore({
      optionGroups: [],
      categories: [
        { name: 'Vazia', products: [{ name: 'Inativo', active: false, variants: one('Único') }] },
        { name: 'Cheia', products: [{ name: 'Ativo', variants: one('Único') }] },
      ],
    });

    expect(names(await catalogOf(host))).toEqual([['Cheia', ['Ativo']]]);
  });

  it('A3: grupo inativo e grupo sem opção ativa saem de optionGroups e de optionGroupIds', async () => {
    const { host } = await productStore({
      categories: [
        {
          name: 'Lanches',
          products: [
            {
              name: 'X',
              variants: one('Único'),
              groups: ['Inativo', 'Sem opção ativa', 'Bom'],
            },
          ],
        },
      ],
      optionGroups: [
        { name: 'Inativo', minSelect: 0, maxSelect: 1, active: false, items: one('A') },
        {
          name: 'Sem opção ativa',
          minSelect: 0,
          maxSelect: 1,
          items: [{ name: 'B', priceCents: 1, active: false }],
        },
        { name: 'Bom', minSelect: 0, maxSelect: 1, items: one('C') },
      ],
    });

    const catalog = await catalogOf(host);

    expect(catalog.optionGroups.map((g) => g.name)).toEqual(['Bom']);
    expect(productOf(catalog, 'X').optionGroupIds).toEqual([catalog.optionGroups[0]!.id]);
  });

  it('A4: esgotado com sold_out_until no passado, no futuro e nulo', async () => {
    const { tenant, host } = await productStore();
    await inTenant(tenant.id, async (tx) => {
      const mark = (product: string, until: ReturnType<typeof sql>) =>
        sql`update product_variants set sold_out = true, sold_out_until = ${until}
            where product_id = (select id from products where name = ${product})`.execute(tx);
      await mark('Coca-Cola', sql`now() - interval '1 hour'`);
      await mark('Guaraná', sql`now() + interval '1 hour'`);
      await mark('Pudim', sql`null`);
    });

    const catalog = await catalogOf(host);
    const soldOut = (name: string) => productOf(catalog, name).variants.map((v) => v.soldOut);

    expect(soldOut('Coca-Cola')).toEqual([false, false]);
    expect(soldOut('Guaraná')).toEqual([true, true]);
    expect(soldOut('Pudim')).toEqual([true]);
    // Todas as variações esgotadas não esgotam o produto (D6 é do isOrderable).
    expect(productOf(catalog, 'Guaraná').soldOut).toBe(false);
  });

  it('o esgotado do produto e da opção também vale só até o sold_out_until', async () => {
    const { tenant, host } = await productStore();
    await inTenant(tenant.id, async (tx) => {
      await sql`update products set sold_out = true where name = 'Coca-Cola'`.execute(tx);
      await sql`update products set sold_out = true, sold_out_until = now() - interval '1 minute'
        where name = 'Guaraná'`.execute(tx);
      await sql`update product_option_items set sold_out = true, sold_out_until = now() + interval '1 day'
        where name = 'Chocolate'`.execute(tx);
    });

    const catalog = await catalogOf(host);

    expect(productOf(catalog, 'Coca-Cola').soldOut).toBe(true);
    expect(productOf(catalog, 'Guaraná').soldOut).toBe(false);
    expect(optionOf(catalog, 'Chocolate').soldOut).toBe(true);
    expect(optionOf(catalog, 'Caramelo').soldOut).toBe(false);
  });
});

describe('cotação', () => {
  const orderPudim = async (host: string, extra: Record<string, unknown> = {}) => {
    const catalog = await catalogOf(host);
    const pudim = productOf(catalog, 'Pudim');
    return {
      catalog,
      input: {
        productId: pudim.id,
        variantId: pudim.variants[0]!.id,
        options: [{ itemId: optionOf(catalog, 'Chocolate').id }],
        quantity: 1,
        ...extra,
      },
    };
  };

  it('A5: Pudim + Chocolate → 200, igual ao quoteProduct sobre o catálogo lido', async () => {
    const { host } = await productStore();
    const { catalog, input } = await orderPudim(host);

    const res = await postQuote(host, { ...input, unitPriceCents: 1, totalCents: 1 });
    const result = quoteProduct(catalog, input);

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(result.ok).toBe(true);
    const body = ProductQuote.parse(await res.json());
    expect(body).toEqual(result.ok && result.quote);
    expect(body).toMatchObject({
      unitPriceCents: 1400,
      totalCents: 1400,
      summary: 'Pudim + Chocolate',
    });
  });

  it('A5b: variação esgotada → 422 variant_sold_out', async () => {
    const { tenant, host } = await productStore();
    await inTenant(tenant.id, (tx) =>
      sql`update product_variants set sold_out = true where name = 'Fatia'`.execute(tx),
    );
    const { input } = await orderPudim(host);

    const res = await postQuote(host, input);

    await expect(errorOf(res)).resolves.toMatchObject({
      status: 422,
      code: 'variant_sold_out',
    });
  });

  it('body fora do contrato → 400', async () => {
    const { host } = await productStore();
    const { input } = await orderPudim(host, { quantity: 0 });

    await expect(errorOf(await postQuote(host, input))).resolves.toMatchObject({
      status: 400,
      code: 'validation_failed',
    });
  });
});

describe('A6. host', () => {
  const valid = {
    productId: '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150',
    variantId: '01a227dd-5ac1-7f50-8e7d-ff8cacfb1151',
    quantity: 1,
  };
  const calls = [
    ['catálogo', (host: string) => getCatalog(host)],
    ['quote', (host: string) => postQuote(host, valid)],
  ] as const;

  it.each(calls)('%s: desconhecido e suspenso → o mesmo 404', async (_name, call) => {
    const { tenant, host } = await productStore();
    await suspendTenant(tenant.id);

    const unknown = await errorOf(await call('nao-existe.loja.localhost'));

    expect(unknown).toMatchObject({ status: 404, code: 'not_found' });
    await expect(errorOf(await call(host))).resolves.toEqual(unknown);
  });
});

describe('catálogo do seed', () => {
  it('P1: categorias, produtos, variações e grupos na ordem do seed, com cache de 10 s', async () => {
    const { host } = await productStore();

    const res = await getCatalog(host);
    const catalog = await catalogOf(host);

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=10');
    expect(catalog.categories.map((c) => [c.name, c.products.map((p) => p.name)])).toEqual(
      DEMO_PRODUCT_SEED.categories.map((c) => [c.name, c.products.map((p) => p.name)]),
    );
    expect(
      catalog.categories.flatMap((c) =>
        c.products.map((p) => [p.name, p.featured, p.variants.map((v) => [v.name, v.priceCents])]),
      ),
    ).toEqual([
      [
        'Coca-Cola',
        true,
        [
          ['Lata 350 ml', 600],
          ['2 L', 1400],
        ],
      ],
      [
        'Guaraná',
        false,
        [
          ['Lata 350 ml', 550],
          ['2 L', 1200],
        ],
      ],
      ['Pudim', false, [['Fatia', 1200]]],
    ]);
    expect(catalog.optionGroups.map((g) => [g.name, g.minSelect, g.maxSelect])).toEqual([
      ['Calda extra', 0, 1],
    ]);
    expect(catalog.optionGroups[0]!.items.map((i) => [i.name, i.priceCents])).toEqual([
      ['Chocolate', 200],
      ['Caramelo', 200],
    ]);
    expect(productOf(catalog, 'Pudim').optionGroupIds).toEqual([catalog.optionGroups[0]!.id]);
  });

  it('P2: não tem nenhum campo fora do PublicProductCatalog', async () => {
    const { host } = await productStore();

    // Sem o parse do Zod, que descartaria um campo a mais.
    const raw = (await (await getCatalog(host)).json()) as {
      categories: { products: { variants: object[] }[] }[];
      optionGroups: { items: object[] }[];
    };
    const products = raw.categories.flatMap((c) => c.products);

    expect(keys([raw])).toEqual(['categories,optionGroups']);
    expect(keys(raw.categories)).toEqual(['id,name,products']);
    expect(keys(products)).toEqual([
      'description,featured,id,name,optionGroupIds,photoUrl,soldOut,variants',
    ]);
    expect(keys(products.flatMap((p) => p.variants))).toEqual(['id,name,priceCents,soldOut']);
    expect(keys(raw.optionGroups)).toEqual(['id,items,maxSelect,minSelect,name']);
    expect(keys(raw.optionGroups.flatMap((g) => g.items))).toEqual(['id,name,priceCents,soldOut']);
  });

  it('P3: loja sem produtos → { categories: [], optionGroups: [] }', async () => {
    const { host } = await productStore(null);

    const res = await getCatalog(host);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ categories: [], optionGroups: [] });
  });

  it('P4: cotar não grava nada nas 7 tabelas', async () => {
    const { tenant, host } = await productStore();
    const tables = [
      'productCategories',
      'products',
      'productVariants',
      'productOptionGroups',
      'productOptionItems',
      'productOptionGroupLinks',
      'catalogSettings',
    ] as const;
    const counts = () =>
      inTenant(tenant.id, async (tx) =>
        Promise.all(
          tables.map(async (t) => (await tx.selectFrom(t).select('tenantId').execute()).length),
        ),
      );
    const catalog = await catalogOf(host);
    const pudim = productOf(catalog, 'Pudim');
    const before = await counts();

    const res = await postQuote(host, {
      productId: pudim.id,
      variantId: pudim.variants[0]!.id,
      options: [{ itemId: optionOf(catalog, 'Caramelo').id }],
      quantity: 2,
    });

    expect(res.status).toBe(200);
    expect(before).toEqual([2, 3, 5, 1, 2, 1, 0]);
    await expect(counts()).resolves.toEqual(before);
  });
});

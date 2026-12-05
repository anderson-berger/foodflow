// Rotas públicas do catálogo de pizza (spec 001, 7.2: Q1, Q2, Q4, Q5, Q6 e Q7).
import { PizzaQuote } from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { describe, expect, it } from 'vitest';
import { suspendTenant } from '../../../platform/auth/__tests__/helpers.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { DEMO_PIZZA_SEED } from '../index.js';
import { catalogOf, errorOf, getCatalog, orderOf, pizzaStore, postQuote } from './fixtures.js';

const keys = (list: object[]) => [...new Set(list.map((o) => Object.keys(o).sort().join(',')))];

describe('Q1. catálogo público', () => {
  it('traz o cardápio na ordem do seed, com a cor dos sabores', async () => {
    const { host } = await pizzaStore();

    const res = await getCatalog(host);
    const catalog = await catalogOf(host);

    expect(res.status).toBe(200);
    expect(catalog.settings).toEqual({
      pricingRule: 'highest',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
    });
    expect(catalog.sizes.map((s) => s.name)).toEqual(['Pequena', 'Média', 'Grande', 'Gigante']);
    expect(catalog.tiers.map((t) => t.name)).toEqual(['Tradicional', 'Especial', 'Doce']);
    expect(catalog.flavors.map((f) => [f.name, f.color])).toEqual(
      DEMO_PIZZA_SEED.flavors.map((f) => [f.name, f.color]),
    );
    expect(catalog.optionGroups.map((g) => [g.name, g.items.map((i) => i.name)])).toEqual([
      ['Borda', ['Sem borda recheada', 'Catupiry', 'Cheddar']],
      ['Adicionais', ['Bacon', 'Azeitona preta']],
    ]);
    // Os preços de cada faixa saem na ordem dos tamanhos.
    expect(catalog.tiers[0]!.prices).toEqual(
      [3490, 4990, 6490, 7990].map((priceCents, i) => ({
        sizeId: catalog.sizes[i]!.id,
        priceCents,
      })),
    );
  });

  it('não tem nenhum campo fora do PublicPizzaCatalog', async () => {
    const { host } = await pizzaStore();

    // Sem o parse do Zod, que descartaria um campo a mais.
    const raw = (await (await getCatalog(host)).json()) as {
      settings: object;
      sizes: object[];
      tiers: { prices: object[] }[];
      flavors: object[];
      optionGroups: { items: { prices: object[] }[] }[];
    };
    const items = raw.optionGroups.flatMap((g) => g.items);

    expect(keys([raw])).toEqual(['flavors,optionGroups,settings,sizes,tiers']);
    expect(keys([raw.settings])).toEqual([
      'allowMixedCategories,fractionOptionPricing,pricingRule',
    ]);
    expect(keys(raw.sizes)).toEqual(['diameterCm,id,maxFlavors,name,slices']);
    expect(keys(raw.tiers)).toEqual(['id,name,prices']);
    expect(keys(raw.tiers.flatMap((t) => t.prices))).toEqual(['priceCents,sizeId']);
    expect(keys(raw.flavors)).toEqual([
      'category,color,description,featured,id,name,photoUrl,soldOut,tierId',
    ]);
    expect(keys(raw.optionGroups)).toEqual(['allowPerFraction,id,items,maxSelect,minSelect,name']);
    expect(keys(items)).toEqual(['id,name,prices,soldOut']);
    expect(keys(items.flatMap((i) => i.prices))).toEqual(['priceCents,sizeId']);
  });

  it('só traz itens ativos, e preços de tamanhos ativos', async () => {
    const [borda, adicionais] = DEMO_PIZZA_SEED.optionGroups;
    const { host } = await pizzaStore({
      ...DEMO_PIZZA_SEED,
      sizes: DEMO_PIZZA_SEED.sizes.map((s) => (s.name === 'Gigante' ? { ...s, active: false } : s)),
      flavors: DEMO_PIZZA_SEED.flavors.map((f) =>
        f.name === 'Margherita' ? { ...f, active: false } : f,
      ),
      optionGroups: [
        {
          ...borda!,
          items: borda!.items.map((i) => (i.name === 'Cheddar' ? { ...i, active: false } : i)),
        },
        { ...adicionais!, active: false },
        // Grupo ativo, mas sem nenhuma opção ativa.
        {
          name: 'Molhos',
          minSelect: 0,
          maxSelect: 1,
          allowPerFraction: false,
          items: [{ name: 'Barbecue', prices: {}, active: false }],
        },
      ],
    });

    const catalog = await catalogOf(host);
    const sizeIds = new Set(catalog.sizes.map((s) => s.id));
    const prices = [
      ...catalog.tiers.flatMap((t) => t.prices),
      ...catalog.optionGroups.flatMap((g) => g.items.flatMap((i) => i.prices)),
    ];

    expect(catalog.sizes.map((s) => s.name)).toEqual(['Pequena', 'Média', 'Grande']);
    expect(catalog.flavors.map((f) => f.name)).not.toContain('Margherita');
    expect(catalog.optionGroups.map((g) => [g.name, g.items.map((i) => i.name)])).toEqual([
      ['Borda', ['Sem borda recheada', 'Catupiry']],
    ]);
    expect(prices).toHaveLength((3 + 2) * 3);
    expect(prices.every((p) => sizeIds.has(p.sizeId))).toBe(true);
  });

  it('sabor sem cor sai com color null', async () => {
    const { host } = await pizzaStore({
      ...DEMO_PIZZA_SEED,
      flavors: [{ name: 'Sem cor', category: 'savory', tier: 'Tradicional' }],
    });

    expect((await catalogOf(host)).flavors).toMatchObject([{ color: null, description: '' }]);
  });

  it('ordena por sort e, no empate, por nome', async () => {
    const { tenant, host } = await pizzaStore();
    await withTenant({ tenantId: tenant.id, accountId: null }, (tx) =>
      tx.updateTable('pizzaFlavors').set({ sort: 0 }).execute(),
    );

    const names = (await catalogOf(host)).flavors.map((f) => f.name);

    expect(names.slice(0, 3)).toEqual([
      'Calabresa',
      'Chocolate com morango',
      'Frango com catupiry',
    ]);
  });
});

describe('quote', () => {
  it('Q2: responde o mesmo que a função pura sobre o catálogo público', async () => {
    const { host } = await pizzaStore();
    const catalog = await catalogOf(host);
    const order = orderOf(catalog);

    const res = await postQuote(host, order);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(quotePizza(catalog, order)).toEqual({ ok: true, quote: body });
    expect(PizzaQuote.parse(body).baseCents).toBe(5790);
  });

  it('Q4: um preço inventado no body é ignorado', async () => {
    const { host } = await pizzaStore();
    const order = orderOf(await catalogOf(host));

    const res = await postQuote(host, { ...order, unitPriceCents: 1, totalCents: 1 });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ unitPriceCents: 5790, totalCents: 5790 });
  });

  it('Q7: o pedido de conferência da 7.1 segue a regra de preço de cada loja', async () => {
    const priceAt = async (host: string) => {
      const order = orderOf(await catalogOf(host), { options: ['Catupiry', 'Bacon'] });
      return PizzaQuote.parse(await (await postQuote(host, order)).json()).unitPriceCents;
    };
    const highest = await pizzaStore();
    const average = await pizzaStore({
      ...DEMO_PIZZA_SEED,
      settings: { pricingRule: 'average' },
    });

    await expect(priceAt(highest.host)).resolves.toBe(7190);
    await expect(priceAt(average.host)).resolves.toBe(6790);
  });

  it('body fora do contrato → 400', async () => {
    const { host } = await pizzaStore();
    const order = orderOf(await catalogOf(host));

    const res = await postQuote(host, { ...order, quantity: 0 });

    await expect(errorOf(res)).resolves.toMatchObject({ status: 400, code: 'validation_failed' });
  });
});

describe('Q5. host', () => {
  const valid = {
    sizeId: '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150',
    fractions: [],
    quantity: 1,
  };
  const calls = [
    ['catálogo', (host: string) => getCatalog(host)],
    ['quote', (host: string) => postQuote(host, valid)],
  ] as const;

  it.each(calls)('%s: desconhecido e suspenso → o mesmo 404', async (_name, call) => {
    const { tenant, host } = await pizzaStore();
    await suspendTenant(tenant.id);

    const unknown = await errorOf(await call('nao-existe.loja.localhost'));

    expect(unknown).toMatchObject({ status: 404, code: 'not_found' });
    await expect(errorOf(await call(host))).resolves.toEqual(unknown);
  });

  it.each(calls)('%s: host com porta → 400', async (_name, call) => {
    const res = await call('forno-alto.loja.localhost:9002');

    await expect(errorOf(res)).resolves.toMatchObject({ status: 400, code: 'validation_failed' });
  });
});

describe('Q6. cache', () => {
  it('o catálogo pode ficar 10 s em cache; o quote, não', async () => {
    const { host } = await pizzaStore();

    const catalog = await getCatalog(host);
    const quoted = await postQuote(host, orderOf(await catalogOf(host)));

    expect(catalog.headers.get('cache-control')).toBe('public, max-age=10');
    expect(quoted.status).toBe(200);
    expect(quoted.headers.get('cache-control')).toBe('no-store');
  });

  it('o 404 do catálogo não vai para o cache', async () => {
    const res = await getCatalog('nao-existe.loja.localhost');

    expect(res.headers.get('cache-control')).toBeNull();
  });
});

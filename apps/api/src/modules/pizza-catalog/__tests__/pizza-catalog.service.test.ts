// Mapeamento dos erros do cálculo e casos de catálogo (tarefa 001/T05).
import { toApiError } from '@foodflow/api-client';
import { describe, expect, it } from 'vitest';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { DEMO_PIZZA_SEED } from '../index.js';
import { getPublicCatalog, quote } from '../pizza-catalog.service.js';
import { catalogOf, orderOf, pizzaStore, postQuote } from './fixtures.js';

describe('erros do cálculo', () => {
  it('os details saem como lista, e o api-client lê a resposta', async () => {
    const { host } = await pizzaStore();
    const order = orderOf(await catalogOf(host), {
      flavors: ['Calabresa', 'Margherita', 'Portuguesa'],
    });

    const res = await postQuote(host, order);
    const error = toApiError(res.status, await res.json());

    expect(error).toMatchObject({
      status: 422,
      code: 'too_many_flavors',
      details: [{ path: 'maxFlavors', issue: '2' }],
    });
    expect(error.requestId).toBeDefined();
  });

  it('sem details, o erro vai sem o campo', async () => {
    const { host } = await pizzaStore();
    const order = orderOf(await catalogOf(host), { flavors: [] });

    const res = await postQuote(host, order);
    const body = (await res.json()) as { error: object };

    expect(res.status).toBe(422);
    expect(body.error).not.toHaveProperty('details');
    await expect(quote(host, order)).rejects.toMatchObject({
      code: 'no_flavors',
      details: undefined,
    });
  });
});

describe('item inativo', () => {
  // Dois caminhos: desativado depois de montado o pedido, e já inativo na gravação.
  it.each([
    [
      'sabor',
      {
        flavors: DEMO_PIZZA_SEED.flavors.map((f) =>
          f.name === 'Calabresa' ? { ...f, active: false } : f,
        ),
      },
      'pizzaFlavors',
      'Calabresa',
      'flavor_not_found',
    ],
    [
      'tamanho',
      {
        sizes: DEMO_PIZZA_SEED.sizes.map((s) => (s.name === 'Média' ? { ...s, active: false } : s)),
      },
      'pizzaSizes',
      'Média',
      'size_not_found',
    ],
  ] as const)('%s inativo não aparece e o quote o recusa', async (...args) => {
    const [, change, table, name, code] = args;
    const { tenant, host } = await pizzaStore();
    const order = orderOf(await catalogOf(host));
    await withTenant({ tenantId: tenant.id, accountId: null }, (tx) =>
      tx.updateTable(table).set({ active: false }).where('name', '=', name).execute(),
    );
    const seededInactive = await pizzaStore({ ...DEMO_PIZZA_SEED, ...change });

    for (const store of [host, seededInactive.host]) {
      const catalog = await getPublicCatalog(store);
      expect([...catalog.sizes, ...catalog.flavors].map((e) => e.name)).not.toContain(name);
    }
    await expect(quote(host, order)).rejects.toMatchObject({ code });
  });
});

describe('loja sem catálogo', () => {
  it('responde listas vazias e as configurações padrão', async () => {
    const { host } = await pizzaStore(null);

    await expect(getPublicCatalog(host)).resolves.toEqual({
      settings: {
        pricingRule: 'highest',
        fractionOptionPricing: 'full',
        allowMixedCategories: true,
      },
      sizes: [],
      tiers: [],
      flavors: [],
      optionGroups: [],
    });
  });
});

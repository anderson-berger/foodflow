// Os desfechos do "Adicionar". Só o fetch é falso: o api-client é o de verdade.
import type { PizzaQuote, PublicPizzaCatalog } from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { computed, effectScope, type EffectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAddToCart } from '../modules/pizza-builder/useAddToCart';
import { usePizzaBuilder } from '../modules/pizza-builder/usePizzaBuilder';
import { useCartStore } from '../stores/cart';
import { useStorefrontStore } from '../stores/storefront';
import { DEMO_CATALOG, FLAVOR, FORNO_ALTO_STORE, SIZE } from '@foodflow/store-core/testing';
import { apiError, fakeApi, json } from './helpers';

let scope: EffectScope;
beforeEach(() => {
  setActivePinia(createPinia());
  scope = effectScope();
});
afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
});

/** O quote que o servidor daria para Calabresa + Quatro queijos na Média. */
function serverQuote(): PizzaQuote {
  const result = quotePizza(DEMO_CATALOG, {
    sizeId: SIZE.media,
    fractions: [
      { position: 0, flavorId: FLAVOR.calabresa },
      { position: 1, flavorId: FLAVOR.quatroQueijos },
    ],
    options: DEMO_CATALOG.optionGroups[0]!.items.slice(0, 1).map((item) => ({ itemId: item.id })),
    quantity: 1,
  });
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

async function setup(
  quote: () => Response | Promise<Response>,
  reloaded: () => Response = () => json(DEMO_CATALOG),
) {
  let catalogCalls = 0;
  const fetch = fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/pizza/catalog': () => (catalogCalls++ === 0 ? json(DEMO_CATALOG) : reloaded()),
    '/pizza/quote': quote,
  });
  const storefront = useStorefrontStore();
  await storefront.load();
  const { builder, addToCart } = scope.run(() => {
    const created = usePizzaBuilder(computed(() => storefront.catalog!));
    return { builder: created, addToCart: useAddToCart(created) };
  })!;
  builder.addFlavor(FLAVOR.calabresa);
  builder.addFlavor(FLAVOR.quatroQueijos);
  fetch.mockClear();
  const urls = () => fetch.mock.calls.map(([url]) => url.split('/').slice(-2).join('/'));
  return { fetch, urls, builder, addToCart, cart: useCartStore() };
}

describe('useAddToCart', () => {
  it('mesmo preço: o quote do servidor vai para o carrinho', async () => {
    // Um summary diferente mostra de onde veio o item.
    const quote = { ...serverQuote(), summary: 'do servidor' };
    const { fetch, urls, builder, addToCart, cart } = await setup(() => json(quote));

    const sending = addToCart.add();
    expect(addToCart.status.value).toBe('sending');

    expect(await sending).toBe('added');
    expect(addToCart.status.value).toBe('idle');
    expect(addToCart.message.value).toBeNull();
    expect(cart.items.map((item) => [item.sizeName, item.quote])).toEqual([['Média', quote]]);
    expect(urls()).toEqual(['pizza/quote']);
    const [, init] = fetch.mock.calls[0]!;
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual(builder.input.value);
  });

  it('preço diferente: recarrega o cardápio, avisa e não adiciona', async () => {
    const quote = { ...serverQuote(), unitPriceCents: 6000, totalCents: 6000 };
    const changed = structuredClone(DEMO_CATALOG);
    changed.tiers[1]!.prices[1]!.priceCents = 6000;
    const { urls, builder, addToCart, cart } = await setup(
      () => json(quote),
      () => json(changed),
    );

    expect(await addToCart.add()).toBe('price-changed');

    expect(cart.count).toBe(0);
    expect(urls()).toEqual(['pizza/quote', 'pizza/catalog']);
    expect(addToCart.message.value).toBe('Os preços foram atualizados. Confira o total.');
    expect(builder.breakdown.value?.pizzaCents).toBe(6000);
    expect(addToCart.status.value).toBe('idle');
  });

  it('422: recarrega, tira o sabor que sumiu e mantém o aviso', async () => {
    const changed: PublicPizzaCatalog = {
      ...DEMO_CATALOG,
      flavors: DEMO_CATALOG.flavors.filter((flavor) => flavor.id !== FLAVOR.quatroQueijos),
    };
    const { builder, addToCart, cart } = await setup(
      () => apiError(422, 'flavor_not_found'),
      () => json(changed),
    );

    expect(await addToCart.add()).toBe('catalog-changed');

    expect(builder.fractions.value).toEqual([FLAVOR.calabresa]);
    expect(cart.count).toBe(0);
    expect(addToCart.message.value).toBe('O cardápio mudou. Revise sua pizza.');
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['falha de rede', () => Promise.reject(new TypeError('sem rede'))],
    ['5xx', () => apiError(500, 'internal_error')],
  ])('%s: avisa, mantém as escolhas, e o aviso some na próxima', async (_name, failure) => {
    const { urls, builder, addToCart, cart } = await setup(failure);

    expect(await addToCart.add()).toBe('failed');

    expect(urls()).toEqual(['pizza/quote']);
    expect(cart.count).toBe(0);
    expect(builder.fractions.value).toEqual([FLAVOR.calabresa, FLAVOR.quatroQueijos]);
    expect(addToCart.message.value).toBe('Não foi possível adicionar. Tente de novo.');

    builder.removeFlavor(FLAVOR.calabresa);
    expect(addToCart.message.value).toBeNull();
  });

  it('se o cardápio não recarrega, é uma falha comum', async () => {
    const { addToCart, cart } = await setup(
      () => apiError(422, 'flavor_not_found'),
      () => apiError(500, 'internal_error'),
    );

    expect(await addToCart.add()).toBe('failed');
    expect(addToCart.status.value).toBe('idle');
    expect(cart.count).toBe(0);
  });
});

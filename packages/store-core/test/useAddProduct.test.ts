// Os desfechos do "Adicionar" do produto. Só o fetch é falso: o api-client é o de verdade.
import type { ProductQuote, PublicProductCatalog } from '@foodflow/contracts';
import { quoteProduct } from '@foodflow/product-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { computed, effectScope, type EffectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useAddProduct,
  useCartStore,
  useProductBuilder,
  useStorefrontStore,
} from '../src/index.js';
import {
  DEMO_CATALOG,
  DEMO_PRODUCT_CATALOG,
  FORNO_ALTO_STORE,
  PRODUCT_ID as ID,
  apiError,
  fakeApi,
  json,
} from '../testing/index.js';

let scope: EffectScope;
beforeEach(() => {
  setActivePinia(createPinia());
  scope = effectScope();
});
afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
});

/** O quote que o servidor daria para a Coca-Cola Lata. */
function serverQuote(): ProductQuote {
  const result = quoteProduct(DEMO_PRODUCT_CATALOG, {
    productId: ID.coke,
    variantId: ID.cokeCan,
    options: [],
    quantity: 1,
  });
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

async function setup(
  quote: () => Response | Promise<Response>,
  reloaded: () => Response = () => json(DEMO_PRODUCT_CATALOG),
) {
  let productCalls = 0;
  const fetch = fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/pizza/catalog': () => json(DEMO_CATALOG),
    '/products/catalog': () => (productCalls++ === 0 ? json(DEMO_PRODUCT_CATALOG) : reloaded()),
    '/products/quote': quote,
  });
  const storefront = useStorefrontStore();
  await storefront.load();
  const { builder, addProduct } = scope.run(() => {
    const created = useProductBuilder(
      computed(() => storefront.products as PublicProductCatalog),
      ID.coke,
    );
    return { builder: created, addProduct: useAddProduct(created) };
  })!;
  fetch.mockClear();
  const urls = () => fetch.mock.calls.map(([url]) => url.split('/').slice(-2).join('/'));
  return { fetch, urls, builder, addProduct, cart: useCartStore() };
}

describe('useAddProduct', () => {
  it('S4: mesmo preço: o quote do servidor vai para o carrinho, com kind product', async () => {
    // Um summary diferente mostra de onde veio o item.
    const quote = { ...serverQuote(), summary: 'do servidor' };
    const { fetch, urls, builder, addProduct, cart } = await setup(() => json(quote));

    const sending = addProduct.add();
    expect(addProduct.status.value).toBe('sending');

    expect(await sending).toBe('added');
    expect(addProduct.status.value).toBe('idle');
    expect(addProduct.message.value).toBeNull();
    // K2: o item guarda a mesma entrada que foi enviada à cotação.
    expect(cart.items).toEqual([
      { id: expect.any(String) as string, kind: 'product', input: builder.input.value, quote },
    ]);
    expect(urls()).toEqual(['products/quote']);
    const [, init] = fetch.mock.calls[0]!;
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual(builder.input.value);
  });

  it('S5: preço diferente: recarrega os produtos, avisa e não adiciona', async () => {
    const quote = { ...serverQuote(), unitPriceCents: 700, totalCents: 700 };
    const { urls, addProduct, cart } = await setup(() => json(quote));

    expect(await addProduct.add()).toBe('price-changed');

    expect(cart.count).toBe(0);
    expect(urls()).toEqual(['products/quote', 'products/catalog']);
    expect(addProduct.message.value).toBe('Os preços foram atualizados. Confira o total.');
  });

  it('S6: 422 variant_sold_out: recarrega e a variação passa para o 2 L', async () => {
    const changed = structuredClone(DEMO_PRODUCT_CATALOG);
    changed.categories[0]!.products[0]!.variants[0]!.soldOut = true;
    const { builder, addProduct, cart } = await setup(
      () => apiError(422, 'variant_sold_out'),
      () => json(changed),
    );
    expect(builder.variantId.value).toBe(ID.cokeCan);

    expect(await addProduct.add()).toBe('catalog-changed');

    expect(builder.variantId.value).toBe(ID.coke2l);
    expect(cart.count).toBe(0);
    expect(addProduct.message.value).toBe('O cardápio mudou. Revise o produto.');
  });

  it('S6b: falha de rede: avisa, mantém a escolha e não adiciona', async () => {
    const { urls, builder, addProduct, cart } = await setup(() =>
      Promise.reject(new TypeError('sem rede')),
    );

    expect(await addProduct.add()).toBe('failed');

    expect(urls()).toEqual(['products/quote']);
    expect(cart.count).toBe(0);
    expect(builder.variantId.value).toBe(ID.cokeCan);
    expect(addProduct.message.value).toBe('Não foi possível adicionar. Tente de novo.');

    builder.selectVariant(ID.coke2l);
    expect(addProduct.message.value).toBeNull();
  });

  it('se o catálogo não recarrega, é uma falha comum', async () => {
    const { addProduct, cart } = await setup(
      () => apiError(422, 'variant_sold_out'),
      () => apiError(500, 'internal_error'),
    );

    expect(await addProduct.add()).toBe('failed');
    expect(addProduct.status.value).toBe('idle');
    expect(cart.count).toBe(0);
  });
});

// Pizza e produto no mesmo carrinho (spec 004, decisão 91; S7 e S8).
import { quotePizza } from '@foodflow/pizza-pricing';
import { quoteProduct } from '@foodflow/product-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useCartStore } from '../src/index.js';
import {
  DEMO_CATALOG,
  DEMO_PRODUCT_CATALOG,
  FLAVOR,
  ITEM,
  PRODUCT_ID,
  SIZE,
} from '../testing/index.js';

const KEY = 'ff.cart.v1';

function pizzaQuote() {
  const result = quotePizza(DEMO_CATALOG, {
    sizeId: SIZE.media,
    fractions: [{ position: 0, flavorId: FLAVOR.calabresa }],
    options: [{ itemId: ITEM.semBorda }],
    quantity: 1,
  });
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

function productQuote() {
  const result = quoteProduct(DEMO_PRODUCT_CATALOG, {
    productId: PRODUCT_ID.coke,
    variantId: PRODUCT_ID.coke2l,
    options: [],
    quantity: 1,
  });
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

/** "Recarregar a página": um Pinia novo lê de novo o que está salvo. */
function reload() {
  setActivePinia(createPinia());
  return useCartStore();
}

beforeEach(() => setActivePinia(createPinia()));

describe('carrinho misto', () => {
  it('S7: uma pizza e um produto voltam do disco, com o kind certo e o total somado', () => {
    const cart = useCartStore();
    cart.add('Média', pizzaQuote());
    cart.addProduct(productQuote());

    const again = reload();

    expect(again.items).toEqual(cart.items);
    expect(again.items.map((item) => item.kind)).toEqual(['pizza', 'product']);
    expect(again.count).toBe(2);
    expect(again.totalCents).toBe(pizzaQuote().totalCents + productQuote().totalCents);
  });

  it('remove vale para os dois tipos', () => {
    const cart = useCartStore();
    cart.add('Média', pizzaQuote());
    cart.addProduct(productQuote());

    cart.remove(cart.items[1]!.id);
    expect(cart.items.map((item) => item.kind)).toEqual(['pizza']);
    cart.remove(cart.items[0]!.id);
    expect(cart.count).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('S8: um item salvo no formato da 003-T05, sem kind, é lido como pizza', () => {
    const quote = pizzaQuote();
    localStorage.setItem(
      KEY,
      JSON.stringify({
        savedAt: Date.now(),
        items: [{ id: 'old-1', sizeName: 'Média', quote }],
      }),
    );

    const cart = reload();

    expect(cart.items).toEqual([{ id: 'old-1', kind: 'pizza', sizeName: 'Média', quote }]);
    expect(cart.totalCents).toBe(quote.totalCents);
  });

  it('um item de produto malformado descarta o carrinho inteiro', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ savedAt: Date.now(), items: [{ id: 'x', kind: 'product', quote: {} }] }),
    );

    expect(reload().count).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

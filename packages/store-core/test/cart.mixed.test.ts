// Pizza e produto no mesmo carrinho (spec 004, decisão 91; S7; spec 006, K3).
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

const KEY = 'ff.cart.v2';

function pizzaInput() {
  return {
    sizeId: SIZE.media,
    fractions: [{ position: 0, flavorId: FLAVOR.calabresa }],
    options: [{ itemId: ITEM.semBorda }],
    quantity: 1,
  };
}

function pizzaQuote() {
  const result = quotePizza(DEMO_CATALOG, pizzaInput());
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

function productInput() {
  return {
    productId: PRODUCT_ID.coke,
    variantId: PRODUCT_ID.coke2l,
    options: [],
    quantity: 1,
  };
}

function productQuote() {
  const result = quoteProduct(DEMO_PRODUCT_CATALOG, productInput());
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
    cart.add('Média', pizzaInput(), pizzaQuote());
    cart.addProduct(productInput(), productQuote());

    const again = reload();

    expect(again.items).toEqual(cart.items);
    expect(again.items.map((item) => item.kind)).toEqual(['pizza', 'product']);
    expect(again.count).toBe(2);
    expect(again.totalCents).toBe(pizzaQuote().totalCents + productQuote().totalCents);
  });

  it('K3: recarregar com os dois itens devolve o input de cada um', () => {
    const cart = useCartStore();
    cart.add('Média', pizzaInput(), pizzaQuote());
    cart.addProduct(productInput(), productQuote());

    const again = reload();

    expect(again.items[0]).toMatchObject({ kind: 'pizza', input: pizzaInput() });
    expect(again.items[1]).toMatchObject({ kind: 'product', input: productInput() });
  });

  it('remove vale para os dois tipos', () => {
    const cart = useCartStore();
    cart.add('Média', pizzaInput(), pizzaQuote());
    cart.addProduct(productInput(), productQuote());

    cart.remove(cart.items[1]!.id);
    expect(cart.items.map((item) => item.kind)).toEqual(['pizza']);
    cart.remove(cart.items[0]!.id);
    expect(cart.count).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull();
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

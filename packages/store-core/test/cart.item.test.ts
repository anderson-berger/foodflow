// O item do cardápio novo no carrinho (spec 013, decisão 176): salvar, trocar, a chave v3 e
// a convivência com a pizza e o produto de hoje.
import type { MenuItemInput } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { quotePizza } from '@foodflow/pizza-pricing';
import { quoteProduct } from '@foodflow/product-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCartQuantity, useCartStore } from '../src/index.js';
import {
  DEMO_CATALOG,
  DEMO_MENU,
  DEMO_PRODUCT_CATALOG,
  FLAVOR,
  ITEM,
  MENU_ID as ID,
  PRODUCT_ID,
  SIZE,
  apiError,
  fakeApi,
  json,
} from '../testing/index.js';

const KEY = 'ff.cart.v3';

const sizedInput = (quantity = 1): MenuItemInput => ({
  kind: 'sized',
  sizeId: ID.media,
  parts: [
    { position: 0, productId: ID.calabresa },
    { position: 1, productId: ID.margherita },
  ],
  options: [{ itemId: ID.semBorda }],
  quantity,
});

const variantInput: MenuItemInput = {
  kind: 'variant',
  productId: ID.coca,
  variantId: ID.coca2l,
  options: [],
  quantity: 1,
};

function quoteOf(input: MenuItemInput) {
  const result = quoteItem(DEMO_MENU, input);
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

function pizza() {
  const input = {
    sizeId: SIZE.media,
    fractions: [{ position: 0, flavorId: FLAVOR.calabresa }],
    options: [{ itemId: ITEM.semBorda }],
    quantity: 1,
  };
  const result = quotePizza(DEMO_CATALOG, input);
  if (!result.ok) throw new Error(result.error);
  return { input, quote: result.quote };
}

function product() {
  const input = {
    productId: PRODUCT_ID.coke,
    variantId: PRODUCT_ID.coke2l,
    options: [],
    quantity: 1,
  };
  const result = quoteProduct(DEMO_PRODUCT_CATALOG, input);
  if (!result.ok) throw new Error(result.error);
  return { input, quote: result.quote };
}

/** "Recarregar a página": um Pinia novo lê de novo o que está salvo. */
function reload() {
  setActivePinia(createPinia());
  return useCartStore();
}

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => vi.unstubAllGlobals());

describe('item novo no carrinho', () => {
  it('addItem guarda o input e a cotação, e o total soma', () => {
    const cart = useCartStore();

    cart.addItem(sizedInput(), quoteOf(sizedInput()));
    cart.addItem(variantInput, quoteOf(variantInput));

    expect(cart.items).toEqual([
      {
        id: expect.any(String) as string,
        kind: 'item',
        input: sizedInput(),
        quote: quoteOf(sizedInput()),
      },
      {
        id: expect.any(String) as string,
        kind: 'item',
        input: variantInput,
        quote: quoteOf(variantInput),
      },
    ]);
    expect(cart.totalCents).toBe(
      quoteOf(sizedInput()).totalCents + quoteOf(variantInput).totalCents,
    );
  });

  it('salvo: recarregar devolve o item, com a mesma entrada', () => {
    const cart = useCartStore();
    cart.addItem(sizedInput(), quoteOf(sizedInput()));
    cart.addItem(variantInput, quoteOf(variantInput));

    const again = reload();

    expect(again.items).toEqual(cart.items);
    expect(again.items[0]).toMatchObject({ kind: 'item', input: sizedInput() });
  });

  it('replaceItem troca a entrada e a cotação, mantendo o id, a posição e o kind', () => {
    const cart = useCartStore();
    cart.addItem(sizedInput(), quoteOf(sizedInput()));
    cart.addItem(variantInput, quoteOf(variantInput));
    const [first] = cart.items;

    cart.replaceItem(first!.id, sizedInput(3), quoteOf(sizedInput(3)));

    expect(cart.items[0]).toMatchObject({ id: first!.id, kind: 'item', input: sizedInput(3) });
    expect(cart.items[0]!.quote.totalCents).toBe(quoteOf(sizedInput()).unitPriceCents * 3);
    expect(cart.items).toHaveLength(2);
    expect(reload().items[0]).toMatchObject({ input: sizedInput(3) });
  });

  it('um carrinho misto (pizza, produto e item novo) se mantém', () => {
    const cart = useCartStore();
    cart.add('Média', pizza().input, pizza().quote);
    cart.addProduct(product().input, product().quote);
    cart.addItem(sizedInput(), quoteOf(sizedInput()));

    const again = reload();

    expect(again.items).toEqual(cart.items);
    expect(again.items.map((item) => item.kind)).toEqual(['pizza', 'product', 'item']);
    expect(again.totalCents).toBe(
      pizza().quote.totalCents + product().quote.totalCents + quoteOf(sizedInput()).totalCents,
    );
  });

  it('um item novo malformado descarta o carrinho inteiro', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ savedAt: Date.now(), items: [{ id: 'x', kind: 'item', quote: {} }] }),
    );

    expect(reload().count).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('o carrinho salvo na chave v2 é descartado, e a chave some', () => {
    localStorage.setItem(
      'ff.cart.v2',
      JSON.stringify({
        savedAt: Date.now(),
        items: [{ id: 'a', kind: 'product', input: product().input, quote: product().quote }],
      }),
    );

    expect(reload().count).toBe(0);
    expect(localStorage.getItem('ff.cart.v2')).toBeNull();
  });
});

describe('quantidade do item novo', () => {
  it('cota com a quantidade nova em /menu/quote e troca o item no mesmo lugar', async () => {
    const quote = quoteOf(sizedInput(2));
    const fetch = fakeApi({ '/menu/quote': () => json(quote) });
    const cart = useCartStore();
    cart.addItem(sizedInput(), quoteOf(sizedInput()));
    const id = cart.items[0]!.id;

    expect(await useCartQuantity().change(id, 2)).toBe('changed');

    expect(fetch.mock.calls[0]![0]).toMatch(/\/menu\/quote$/);
    expect(cart.items[0]).toMatchObject({ id, kind: 'item', input: sizedInput(2), quote });
  });

  it('422: o carrinho fica igual e o desfecho é unavailable', async () => {
    fakeApi({ '/menu/quote': () => apiError(422, 'option_sold_out') });
    const cart = useCartStore();
    cart.addItem(sizedInput(), quoteOf(sizedInput()));
    const id = cart.items[0]!.id;

    expect(await useCartQuantity().change(id, 2)).toBe('unavailable');

    expect(cart.items[0]).toMatchObject({ input: sizedInput() });
  });
});

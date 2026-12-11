// A quantidade no carrinho (carrinho/quantidade, Q4 a Q10 e Q12). Só o fetch é falso.
import { MenuItemInput, type MenuQuote } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_ITEM_QUANTITY, useCartQuantity, useCartStore } from '../src/index.js';
import { DEMO_MENU, MENU_ID as ID, apiError, fakeApi, json } from '../testing/index.js';

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => vi.unstubAllGlobals());

// A Coca (item de variação) e a pizza (item com tamanho): os dois cotam em /menu/quote.
const productInput = (quantity: number): MenuItemInput => ({
  kind: 'variant',
  productId: ID.coca,
  variantId: ID.cocaLata,
  options: [],
  quantity,
});
const pizzaInput = (quantity: number): MenuItemInput => ({
  kind: 'sized',
  sizeId: ID.media,
  parts: [{ position: 0, productId: ID.calabresa }],
  options: [{ itemId: ID.semBorda }],
  quantity,
});

function quoteOf(input: MenuItemInput): MenuQuote {
  const result = quoteItem(DEMO_MENU, input);
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}
const productQuote = (quantity: number) => quoteOf(productInput(quantity));
const pizzaQuote = (quantity: number) => quoteOf(pizzaInput(quantity));

type Route = () => Response | Promise<Response>;

/** Carrinho com uma pizza, uma Coca e uma pizza, nessa ordem. */
function setup(routes: { product?: Route; pizza?: Route } = {}) {
  const fetch = fakeApi({
    '/menu/quote': routes.product ?? routes.pizza ?? (() => json(productQuote(3))),
  });
  const cart = useCartStore();
  cart.addItem(pizzaInput(1), pizzaQuote(1));
  cart.addItem(productInput(1), productQuote(1));
  cart.addItem(pizzaInput(1), pizzaQuote(1));
  const ids = cart.items.map((item) => item.id);
  return { fetch, cart, ids, quantity: useCartQuantity() };
}

const bodyOf = (fetch: ReturnType<typeof setup>['fetch'], call = 0) =>
  JSON.parse(fetch.mock.calls[call]![1]!.body as string) as { quantity: number };

/** Uma rota que só responde quando o teste manda. */
function gate(response: () => Response) {
  let open: () => void = () => undefined;
  const route: Route = () =>
    new Promise<Response>((resolve) => {
      open = () => resolve(response());
    });
  return { route, open: () => open() };
}

describe('useCartQuantity', () => {
  it('Q4: produto: cota com a quantidade nova e troca o item no mesmo lugar', async () => {
    const { fetch, cart, ids, quantity } = setup();

    expect(await quantity.change(ids[1]!, 3)).toBe('changed');

    expect(fetch.mock.calls[0]![0]).toMatch(/\/menu\/quote$/);
    expect(fetch.mock.calls[0]![1]!.method).toBe('POST');
    expect(bodyOf(fetch).quantity).toBe(3);
    expect(cart.items.map((item) => item.id)).toEqual(ids);
    expect(cart.items[1]!.input.quantity).toBe(3);
    expect(cart.items[1]!.quote.totalCents).toBe(productQuote(3).totalCents);
  });

  it('Q4: o preço é o do servidor, mesmo que tenha mudado', async () => {
    const changed = { ...productQuote(3), unitPriceCents: 999, totalCents: 2997 };
    const { cart, ids, quantity } = setup({ product: () => json(changed) });

    await quantity.change(ids[1]!, 3);

    expect(cart.items[1]!.quote.totalCents).toBe(2997);
  });

  it('Q5: pizza (item com tamanho): cota em /menu/quote e a cotação do servidor vale', async () => {
    const { fetch, cart, ids, quantity } = setup({ pizza: () => json(pizzaQuote(2)) });

    expect(await quantity.change(ids[0]!, 2)).toBe('changed');

    expect(fetch.mock.calls[0]![0]).toMatch(/\/menu\/quote$/);
    expect(bodyOf(fetch).quantity).toBe(2);
    const item = cart.items[0]!;
    expect(item.input.quantity).toBe(2);
    expect(item.quote.totalCents).toBe(pizzaQuote(2).totalCents);
  });

  it('Q6: 0 vira 1 e 99 vira 50', async () => {
    const { fetch, cart, ids, quantity } = setup({
      product: () => json(productQuote(50)),
    });
    await quantity.change(ids[1]!, 99);
    expect(bodyOf(fetch).quantity).toBe(50);

    // Já está em 50: limitar 99 não muda nada e não chama a API.
    fetch.mockClear();
    expect(await quantity.change(ids[1]!, 99)).toBe('unchanged');
    expect(fetch).not.toHaveBeenCalled();

    // De 3 para 0: cota com 1.
    cart.replaceItem(ids[1]!, productInput(3), productQuote(3));
    await quantity.change(ids[1]!, 0);
    expect(bodyOf(fetch).quantity).toBe(1);
  });

  it('Q7: mesma quantidade, item que não existe e recotação em andamento não chamam a API', async () => {
    const slow = gate(() => json(productQuote(3)));
    const { fetch, ids, quantity } = setup({ product: slow.route });

    expect(await quantity.change(ids[1]!, 1)).toBe('unchanged');
    expect(await quantity.change('nao-existe', 2)).toBe('unchanged');
    expect(fetch).not.toHaveBeenCalled();

    const first = quantity.change(ids[1]!, 3);
    expect(await quantity.change(ids[1]!, 4)).toBe('unchanged');
    expect(fetch).toHaveBeenCalledTimes(1);
    slow.open();
    expect(await first).toBe('changed');
  });

  it('Q8: durante a recotação o id está em pending, e depois não', async () => {
    const slow = gate(() => json(productQuote(3)));
    const { ids, quantity } = setup({ product: slow.route });

    const running = quantity.change(ids[1]!, 3);
    expect(quantity.pending.value.has(ids[1]!)).toBe(true);
    slow.open();
    await running;

    expect(quantity.pending.value.size).toBe(0);
  });

  it('Q9: 422: o carrinho fica igual, com a mensagem e o desfecho unavailable', async () => {
    const { cart, ids, quantity } = setup({ product: () => apiError(422, 'variant_sold_out') });
    const before = cart.items;

    expect(await quantity.change(ids[1]!, 3)).toBe('unavailable');

    expect(cart.items).toEqual(before);
    expect(quantity.errors.value[ids[1]!]).toBe(
      'Este item mudou no cardápio. Remova e adicione de novo.',
    );
    expect(quantity.pending.value.size).toBe(0);
  });

  it('Q9: 500: o carrinho fica igual, com a mensagem e o desfecho failed; o erro some na próxima mudança', async () => {
    let fail = true;
    const { cart, ids, quantity } = setup({
      product: () => (fail ? apiError(500, 'internal_error') : json(productQuote(3))),
    });
    const before = cart.items;

    expect(await quantity.change(ids[1]!, 3)).toBe('failed');
    expect(cart.items).toEqual(before);
    expect(quantity.errors.value[ids[1]!]).toBe(
      'Não foi possível mudar a quantidade. Tente de novo.',
    );

    fail = false;
    expect(await quantity.change(ids[1]!, 3)).toBe('changed');
    expect(quantity.errors.value[ids[1]!]).toBeUndefined();
  });

  it('Q10: item removido durante a recotação: continua removido e o desfecho é unchanged', async () => {
    const slow = gate(() => json(productQuote(3)));
    const { cart, ids, quantity } = setup({ product: slow.route });

    const running = quantity.change(ids[1]!, 3);
    cart.remove(ids[1]!);
    slow.open();

    expect(await running).toBe('unchanged');
    expect(cart.items.map((item) => item.id)).toEqual([ids[0], ids[2]]);
  });

  it('Q12: MAX_ITEM_QUANTITY é o limite do contrato', () => {
    expect(MAX_ITEM_QUANTITY).toBe(50);
    for (const input of [productInput(1), pizzaInput(1)]) {
      expect(MenuItemInput.safeParse({ ...input, quantity: MAX_ITEM_QUANTITY }).success).toBe(true);
      expect(MenuItemInput.safeParse({ ...input, quantity: MAX_ITEM_QUANTITY + 1 }).success).toBe(
        false,
      );
    }
  });
});

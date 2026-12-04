// O useCheckout: a tentativa, o envio e o sucesso (spec 006, 10.2). Só o fetch é falso.
import type { PublicStore } from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { findPlacedOrder, useCartStore, useCheckout, useStorefrontStore } from '../src/index.js';
import { newTrackingToken } from '../src/checkout/attempt.js';
import { loadCustomer } from '../src/checkout/customer-storage.js';
import {
  DEMO_CATALOG,
  FLAVOR,
  FORNO_ALTO_STORE,
  ITEM,
  SIZE,
  apiError,
  fakeApi,
  json,
} from '../testing/index.js';

const store: PublicStore = structuredClone(FORNO_ALTO_STORE);
store.units[0]!.pickup = { enabled: true, minutes: { min: 20, max: 30 } };
store.units[0]!.payments = { ...store.units[0]!.payments, pix: true };

const TOKEN = newTrackingToken();

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => vi.unstubAllGlobals());

function addPizza() {
  const input = {
    sizeId: SIZE.media,
    fractions: [{ position: 0, flavorId: FLAVOR.calabresa }],
    options: [{ itemId: ITEM.semBorda }],
    quantity: 1,
  };
  const result = quotePizza(DEMO_CATALOG, input);
  if (!result.ok) throw new Error(result.error);
  useCartStore().add('Média', input, result.quote);
}

async function setup(orders: () => Response | Promise<Response>) {
  const fetch = fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(store),
    '/pizza/catalog': () => json(DEMO_CATALOG),
    '/orders': orders,
  });
  addPizza();
  await useStorefrontStore().load();
  const checkout = useCheckout();
  // Uma só opção de cada: já vêm escolhidas.
  Object.assign(checkout.form, { name: 'Maria Souza', phone: '(11) 98765-4321' });
  fetch.mockClear();
  const bodies = () =>
    fetch.mock.calls
      .filter(([url]) => url.endsWith('/orders'))
      .map(([, init]) => JSON.parse(init?.body as string) as Record<string, unknown>);
  return { fetch, checkout, bodies };
}

describe('useCheckout', () => {
  it('com uma opção só de entrega e de pagamento, elas já vêm escolhidas', async () => {
    const { checkout } = await setup(() => json({}));
    expect(checkout.form.fulfillment).toBe('pickup');
    expect(checkout.form.paymentMethod).toBe('pix');
    expect(checkout.disabledReason.value).toBeNull();
  });

  it('L5: falha de rede e novo envio levam a mesma idempotencyKey e o mesmo trackingToken', async () => {
    let calls = 0;
    const { checkout, bodies } = await setup(() => {
      if (calls++ === 0) return Promise.reject(new TypeError('Failed to fetch'));
      return json({ number: 7, trackingToken: TOKEN }, 201);
    });

    expect(await checkout.submit()).toBeNull();
    expect(checkout.message.value).toBe('Não foi possível enviar. Tente de novo.');
    expect(checkout.status.value).toBe('idle');
    expect(await checkout.submit()).toBe(TOKEN);

    const [first, second] = bodies();
    expect(second!.idempotencyKey).toBe(first!.idempotencyKey);
    expect(second!.trackingToken).toBe(first!.trackingToken);
  });

  it('sucesso: grava o pedido e o cliente, esvazia o carrinho e a próxima tentativa tem chave nova', async () => {
    const { checkout, bodies } = await setup(() => json({ number: 7, trackingToken: TOKEN }, 201));

    expect(await checkout.submit()).toBe(TOKEN);

    expect(useCartStore().count).toBe(0);
    expect(checkout.placed.value).toBe(true);
    expect(findPlacedOrder(TOKEN)?.number).toBe(7);
    expect(loadCustomer()).toEqual({
      name: 'Maria Souza',
      phone: '(11) 98765-4321',
      address: null,
    });

    addPizza();
    await checkout.submit();
    expect(bodies()[1]!.idempotencyKey).not.toBe(bodies()[0]!.idempotencyKey);
  });

  it('erro de validação: nenhum POST', async () => {
    const { checkout, bodies } = await setup(() => json({}));
    checkout.form.name = '';

    expect(await checkout.submit()).toBeNull();

    expect(checkout.errors.value).toHaveProperty('name');
    expect(bodies()).toHaveLength(0);
    await nextTick();
  });

  it('429: a mensagem de muitos pedidos, e a tentativa continua a mesma', async () => {
    const { checkout, bodies } = await setup(() => apiError(429, 'too_many_attempts'));
    await checkout.submit();
    await checkout.submit();
    expect(checkout.message.value).toBe('Muitos pedidos seguidos. Tente em alguns minutos.');
    expect(bodies()[1]!.idempotencyKey).toBe(bodies()[0]!.idempotencyKey);
  });
});

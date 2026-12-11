// O pedido com o item do cardápio novo (spec 013, C9, parte do store-core). Só o fetch é falso.
import { PlaceOrderInput, type PublicStore } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCartStore, useCheckout, useStorefrontStore } from '../src/index.js';
import { newTrackingToken } from '../src/checkout/attempt.js';
import { emptyForm, toPlaceOrderInput, validateForm } from '../src/checkout/form.js';
import {
  DEMO_CATALOG,
  DEMO_MENU,
  FORNO_ALTO_STORE,
  MENU_ID as ID,
  apiError,
  fakeApi,
  json,
} from '../testing/index.js';

const store: PublicStore = structuredClone(FORNO_ALTO_STORE);
store.units[0]!.pickup = { enabled: true, minutes: { min: 20, max: 30 } };
store.units[0]!.payments = { ...store.units[0]!.payments, pix: true };

const TOKEN = newTrackingToken();

const input = {
  kind: 'sized' as const,
  sizeId: ID.media,
  parts: [
    { position: 0, productId: ID.calabresa },
    { position: 1, productId: ID.margherita },
  ],
  options: [{ itemId: ID.semBorda }],
  quantity: 1,
};

function quote() {
  const result = quoteItem(DEMO_MENU, input);
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => vi.unstubAllGlobals());

describe('checkout com o item novo', () => {
  it('toPlaceOrderInput manda kind item e o input, sem o preço, e o contrato aceita', () => {
    const cart = useCartStore();
    cart.addItem(input, quote());
    const unit = store.units[0]!;
    const form = { ...emptyForm(), name: 'Maria Souza', phone: '(11) 98765-4321' };

    const body = toPlaceOrderInput(
      { ...form, fulfillment: 'pickup', paymentMethod: 'pix' },
      cart.items,
      { idempotencyKey: crypto.randomUUID(), trackingToken: TOKEN },
      unit,
    );

    expect(body.items).toEqual([{ kind: 'item', input }]);
    expect(body.expectedTotalCents).toBe(quote().totalCents);
    expect(PlaceOrderInput.safeParse(body).success).toBe(true);
    expect(
      validateForm({ ...form, fulfillment: 'pickup', paymentMethod: 'pix' }, cart.items, unit),
    ).toEqual({});
  });

  it('o envio leva o item novo no corpo do pedido', async () => {
    const fetch = fakeApi({
      '/by-host/forno-alto.loja.localhost': () => json(store),
      '/pizza/catalog': () => json(DEMO_CATALOG),
      '/orders': () => json({ number: 7, trackingToken: TOKEN }, 201),
    });
    useCartStore().addItem(input, quote());
    await useStorefrontStore().load();
    const checkout = useCheckout();
    Object.assign(checkout.form, { name: 'Maria Souza', phone: '(11) 98765-4321' });
    fetch.mockClear();

    expect(await checkout.submit()).toBe(TOKEN);

    const call = fetch.mock.calls.find(([url]) => url.endsWith('/orders'));
    const body = JSON.parse(call?.[1]?.body as string) as { items: unknown[] };
    expect(body.items).toEqual([{ kind: 'item', input }]);
    expect(useCartStore().count).toBe(0);
  });

  it('order_total_changed: o item novo é cotado de novo em /menu/quote', async () => {
    const changed = { ...quote(), unitPriceCents: 6100, totalCents: 6100 };
    const fetch = fakeApi({
      '/by-host/forno-alto.loja.localhost': () => json(store),
      '/pizza/catalog': () => json(DEMO_CATALOG),
      '/orders': () => apiError(409, 'order_total_changed'),
      '/menu/quote': () => json(changed),
    });
    const cart = useCartStore();
    cart.addItem(input, quote());
    await useStorefrontStore().load();
    const checkout = useCheckout();
    Object.assign(checkout.form, { name: 'Maria Souza', phone: '(11) 98765-4321' });
    fetch.mockClear();

    expect(await checkout.submit()).toBeNull();

    expect(fetch.mock.calls.some(([url]) => url.endsWith('/menu/quote'))).toBe(true);
    expect(cart.items[0]!.quote.totalCents).toBe(6100);
  });
});

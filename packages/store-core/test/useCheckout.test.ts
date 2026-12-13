// O useCheckout: a tentativa, o envio e o sucesso (spec 006, 10.2). Só o fetch é falso.
import type { MenuItemInput, PublicStore } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { findPlacedOrder, useCartStore, useCheckout, useStorefrontStore } from '../src/index.js';
import { newTrackingToken } from '../src/checkout/attempt.js';
import { loadCustomer } from '../src/checkout/customer-storage.js';
import { DEMO_MENU, FORNO_ALTO_STORE, MENU_ID, apiError, fakeApi, json } from '../testing/index.js';

const store: PublicStore = structuredClone(FORNO_ALTO_STORE);
store.units[0]!.pickup = { enabled: true, minutes: { min: 20, max: 30 } };
store.units[0]!.payments = { ...store.units[0]!.payments, pix: true };

const TOKEN = newTrackingToken();

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => vi.unstubAllGlobals());

function addPizza() {
  const input: MenuItemInput = {
    kind: 'sized',
    sizeId: MENU_ID.media,
    parts: [{ position: 0, productId: MENU_ID.calabresa }],
    options: [{ itemId: MENU_ID.semBorda }],
    quantity: 1,
  };
  const result = quoteItem(DEMO_MENU, input);
  if (!result.ok) throw new Error(result.error);
  useCartStore().addItem(input, result.quote);
}

async function setup(orders: () => Response | Promise<Response>) {
  const fetch = fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(store),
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

describe('useCheckout: endereço pelo CEP (spec 025)', () => {
  const CENTRO = '00000000-0000-7000-8000-000000000a01';
  const JARDIM = '00000000-0000-7000-8000-000000000a02';
  const delivering: PublicStore = structuredClone(FORNO_ALTO_STORE);
  Object.assign(delivering.units[0]!, {
    city: 'Campinas',
    state: 'SP',
    delivery: {
      mode: 'neighborhoods',
      feeCents: null,
      minutes: { min: 40, max: 60 },
      neighborhoods: [
        { id: CENTRO, name: 'Centro', feeCents: 500 },
        { id: JARDIM, name: 'Jardim São Paulo', feeCents: 700 },
      ],
    },
    payments: { ...delivering.units[0]!.payments, pix: true },
  });
  const cepResult = {
    postalCode: '13010100',
    street: 'Rua Barão de Jaguara',
    district: 'CENTRO',
    city: 'Campinas',
    state: 'SP',
    cityIbgeCode: '3509502',
    location: null,
  };

  async function open(cep: () => Response | Promise<Response>) {
    const fetch = fakeApi({
      '/by-host/forno-alto.loja.localhost': () => json(delivering),
      '/public/cep/13010100': cep,
      '/orders': () => json({ number: 1, trackingToken: TOKEN }, 201),
    });
    addPizza();
    await useStorefrontStore().load();
    const checkout = useCheckout();
    Object.assign(checkout.form, { name: 'Maria Souza', phone: '(11) 98765-4321' });
    checkout.form.fulfillment = 'delivery';
    return { checkout, fetch };
  }

  it('cidade e UF já vêm com as da loja', async () => {
    const { checkout } = await open(() => json(cepResult));
    expect(checkout.form).toMatchObject({ city: 'Campinas', state: 'SP' });
  });

  it('CEP completo preenche o endereço e marca a área, sem acento nem maiúscula', async () => {
    const { checkout } = await open(() => json(cepResult));

    expect(await checkout.setPostalCode('13010100')).toBe(true);

    expect(checkout.form).toMatchObject({
      postalCode: '13010-100',
      street: 'Rua Barão de Jaguara',
      district: 'CENTRO',
      neighborhoodId: CENTRO,
    });
    expect(checkout.areaHint.value).toEqual({ kind: 'suggested' });
    expect(checkout.feeCents.value).toBe(500);
    expect(checkout.cepStatus.value).toBe('idle');
  });

  it('CEP incompleto não busca', async () => {
    const { checkout, fetch } = await open(() => json(cepResult));
    fetch.mockClear();
    expect(await checkout.setPostalCode('1301010')).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    expect(checkout.form.postalCode).toBe('13010-10');
  });

  it('bairro fora da lista: avisa, não marca nada e barra o envio', async () => {
    const { checkout, fetch } = await open(() => json({ ...cepResult, district: 'Taquaral' }));

    await checkout.setPostalCode('13010100');

    expect(checkout.form.neighborhoodId).toBeNull();
    expect(checkout.areaHint.value).toEqual({ kind: 'unmatched', district: 'Taquaral' });
    Object.assign(checkout.form, { number: '10' });
    fetch.mockClear();
    expect(await checkout.submit()).toBeNull();
    expect(checkout.errors.value).toEqual({ neighborhoodId: 'Escolha o bairro' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('não troca a área que o cliente já escolheu', async () => {
    const { checkout } = await open(() => json(cepResult));
    checkout.form.neighborhoodId = JARDIM;

    await checkout.setPostalCode('13010100');

    expect(checkout.form.neighborhoodId).toBe(JARDIM);
    expect(checkout.areaHint.value).toBeNull();
  });

  it('CEP que não existe ou API fora do ar: avisa e deixa os campos livres', async () => {
    const missing = await open(() => apiError(404, 'cep_not_found'));
    expect(await missing.checkout.setPostalCode('13010100')).toBe(false);
    expect(missing.checkout.cepStatus.value).toBe('not_found');
    expect(missing.checkout.form.street).toBe('');

    const down = await open(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(await down.checkout.setPostalCode('13010100')).toBe(false);
    expect(down.checkout.cepStatus.value).toBe('unavailable');
  });

  it('com o CEP fora do ar, o pedido sai só com rua, número, bairro, cidade e UF', async () => {
    const { checkout, fetch } = await open(() => Promise.reject(new TypeError('Failed to fetch')));
    await checkout.setPostalCode('13010100');
    checkout.setCepManual(true);
    Object.assign(checkout.form, {
      street: 'Rua A',
      number: '5',
      district: 'Centro',
      neighborhoodId: CENTRO,
    });
    fetch.mockClear();

    expect(await checkout.submit()).toBe(TOKEN);

    const body = JSON.parse(
      fetch.mock.calls.find(([url]) => url.endsWith('/orders'))![1]!.body as string,
    ) as { fulfillment: unknown };
    expect(body.fulfillment).toEqual({
      type: 'delivery',
      neighborhoodId: CENTRO,
      address: { street: 'Rua A', number: '5', district: 'Centro', city: 'Campinas', state: 'SP' },
    });
  });

  it('uma busca que chega atrasada não sobrescreve o CEP seguinte', async () => {
    let release: (res: Response) => void = () => {};
    const { checkout } = await open(() => new Promise<Response>((resolve) => (release = resolve)));
    const first = checkout.setPostalCode('13010100');
    await checkout.setPostalCode('1301');
    release(json(cepResult));

    expect(await first).toBe(false);
    expect(checkout.form.street).toBe('');
  });

  it('o endereço do pedido fica lembrado no v2 e volta no próximo checkout', async () => {
    const { checkout } = await open(() => json(cepResult));
    await checkout.setPostalCode('13010100');
    checkout.form.number = '10';
    await checkout.submit();

    expect(loadCustomer()?.address).toMatchObject({
      neighborhoodId: CENTRO,
      postalCode: '13010-100',
      street: 'Rua Barão de Jaguara',
      number: '10',
    });
    setActivePinia(createPinia());
    expect(useCheckout().form).toMatchObject({ street: 'Rua Barão de Jaguara', number: '10' });
  });
});

describe('useCheckout: área pelo ponto do endereço (spec 030)', () => {
  const CENTRO = '00000000-0000-7000-8000-000000000a01';
  const JARDIM = '00000000-0000-7000-8000-000000000a02';
  const delivering: PublicStore = structuredClone(FORNO_ALTO_STORE);
  Object.assign(delivering.units[0]!, {
    city: 'Campinas',
    state: 'SP',
    delivery: {
      mode: 'neighborhoods',
      feeCents: null,
      minutes: { min: 40, max: 60 },
      neighborhoods: [
        { id: CENTRO, name: 'Centro', feeCents: 500 },
        { id: JARDIM, name: 'Jardim São Paulo', feeCents: 700 },
      ],
    },
  });

  async function open(area: () => Response | Promise<Response>) {
    const fetch = fakeApi({
      '/by-host/forno-alto.loja.localhost': () => json(delivering),
      '/delivery-area': area,
    });
    addPizza();
    await useStorefrontStore().load();
    const checkout = useCheckout();
    checkout.form.fulfillment = 'delivery';
    Object.assign(checkout.form, { street: 'Rua A', number: '10' });
    const calls = () => fetch.mock.calls.filter(([url]) => url.includes('/delivery-area'));
    return { checkout, calls };
  }

  it('match marca a área, avisa "pelo endereço" e muda a taxa', async () => {
    const { checkout, calls } = await open(() => json({ match: JARDIM }));

    await checkout.locateArea();

    expect(checkout.form.neighborhoodId).toBe(JARDIM);
    expect(checkout.areaHint.value).toEqual({ kind: 'by_address' });
    expect(checkout.feeCents.value).toBe(700);
    const url = new URL(calls()[0]![0], 'http://x');
    expect(url.searchParams.get('street')).toBe('Rua A');
    expect(url.searchParams.get('city')).toBe('Campinas');
  });

  it('não troca a escolha do cliente', async () => {
    const { checkout } = await open(() => json({ match: JARDIM }));
    checkout.form.neighborhoodId = CENTRO;

    await checkout.locateArea();

    expect(checkout.form.neighborhoodId).toBe(CENTRO);
    expect(checkout.areaHint.value).toBeNull();
  });

  it('outside só avisa, e o cliente ainda escolhe', async () => {
    const { checkout } = await open(() => json({ outside: true }));

    await checkout.locateArea();

    expect(checkout.areaHint.value).toEqual({ kind: 'outside' });
    expect(checkout.form.neighborhoodId).toBeNull();
    checkout.form.neighborhoodId = CENTRO;
    expect(checkout.feeCents.value).toBe(500);
  });

  it('unknown e erro mantêm o que já havia, sem travar', async () => {
    const unknown = await open(() => json({ unknown: true }));
    unknown.checkout.form.neighborhoodId = CENTRO;
    await unknown.checkout.locateArea();
    expect(unknown.checkout.form.neighborhoodId).toBe(CENTRO);
    expect(unknown.checkout.areaHint.value).toBeNull();

    const down = await open(() => Promise.reject(new TypeError('Failed to fetch')));
    await down.checkout.locateArea();
    expect(down.checkout.areaHint.value).toBeNull();
  });

  it('o mesmo endereço não chama de novo; outro número chama', async () => {
    const { checkout, calls } = await open(() => json({ outside: true }));

    await checkout.locateArea();
    await checkout.locateArea();
    expect(calls()).toHaveLength(1);

    checkout.form.number = '11';
    await checkout.locateArea();
    expect(calls()).toHaveLength(2);
  });

  it('sem número, ou na retirada, não chama', async () => {
    const { checkout, calls } = await open(() => json({ outside: true }));
    checkout.form.number = '';
    await checkout.locateArea();
    checkout.form.number = '10';
    checkout.form.fulfillment = 'pickup';
    await checkout.locateArea();
    expect(calls()).toHaveLength(0);
  });
});

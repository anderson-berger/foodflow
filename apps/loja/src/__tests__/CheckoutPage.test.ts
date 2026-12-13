// A página /checkout, montadas pelas rotas da loja. Só o fetch é
// falso: o api-client e o store-core são os de verdade.
import { DEFAULT_THEME, ERRORS, type MenuItemInput, type PublicStore } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { useCartStore } from '@foodflow/store-core';
import { DEMO_MENU, FORNO_ALTO_STORE, MENU_ID } from '@foodflow/store-core/testing';
import { createPinia, setActivePinia } from 'pinia';
import type { App as VueApp } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppRoot from '../App.vue';
import { all, apiError, fakeApi, get, json, mountPage, settle, text } from './helpers';

const STORE_PATH = '/by-host/forno-alto.loja.localhost';
const NEIGHBORHOOD = '00000000-0000-7000-8000-000000000501';
const TOKEN = 'A'.repeat(43);

const trackedOrder = (number: number) => ({
  number,
  status: 'pending',
  paymentStatus: 'pending',
  fulfillment: 'pickup',
  neighborhoodName: null,
  items: [{ name: 'Calabresa', sizeName: 'Média', quantity: 1, totalCents: 4990 }],
  subtotalCents: 4990,
  deliveryFeeCents: 0,
  couponCode: null,
  discountCents: 0,
  totalCents: 4990,
  paymentMethod: 'pix',
  changeForCents: null,
  pixPayload: null,
  minutes: { min: 20, max: 30 },
  statusReason: null,
  createdAt: '2026-01-01T12:00:00.000Z',
  acceptedAt: null,
  unit: { name: 'Matriz', phone: null },
});

type Unit = PublicStore['units'][number];
const baseUnit = (): Unit => structuredClone(FORNO_ALTO_STORE.units[0]!);

function pickupUnit(changes: Partial<Unit> = {}): Unit {
  return {
    ...baseUnit(),
    pickup: { enabled: true, minutes: { min: 20, max: 30 } },
    payments: { cash: false, pix: true, credit: false, debit: false, mealVoucher: false },
    ...changes,
  };
}

let app: VueApp | undefined;

function addPizza(productId: string = MENU_ID.calabresa) {
  const input: MenuItemInput = {
    kind: 'sized',
    sizeId: MENU_ID.media,
    parts: [{ position: 0, productId }],
    options: [{ itemId: MENU_ID.semBorda }],
    quantity: 1,
  };
  const result = quoteItem(DEMO_MENU, input);
  if (!result.ok) throw new Error(result.error);
  useCartStore().addItem(input, result.quote);
  return result.quote;
}

interface Routes {
  units?: Unit[];
  orders?: () => Response | Promise<Response>;
  track?: () => Response | Promise<Response>;
  quote?: () => Response | Promise<Response>;
  /** A resposta de GET /public/cep/13010100; sem ela, o CEP não é consultado. */
  cep?: () => Response | Promise<Response>;
  /** A resposta de GET /delivery-area; sem ela, o endereço não é localizado. */
  area?: () => Response | Promise<Response>;
}

/** Abre o app na rota dada, com o carrinho que já estiver salvo. */
async function open(
  path: string,
  { units = [pickupUnit()], orders, track, quote, cep, area }: Routes = {},
) {
  const fetch = fakeApi({
    [STORE_PATH]: () =>
      json({
        storeName: 'Forno Alto',
        appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
        featuredCoupon: null,
        units,
      }),
    '/menu': () => json(DEMO_MENU),
    ...(orders ? { '/orders': orders } : {}),
    ...(track ? { '/orders/track': track } : {}),
    ...(quote ? { '/menu/quote': quote } : {}),
    ...(cep ? { '/public/cep/13010100': cep } : {}),
    ...(area ? { '/delivery-area': area } : {}),
  });
  const mounted = await mountPage(AppRoot, { path });
  app = mounted.app;
  // A navegação com carga preguiçosa de página termina depois do primeiro settle.
  await settle();
  await settle();
  const posts = () =>
    fetch.mock.calls
      .filter(([url]) => url.endsWith('/orders'))
      .map(
        ([, init]) =>
          JSON.parse(init?.body as string) as {
            expectedTotalCents: number;
            [key: string]: unknown;
          },
      );
  return { fetch, router: mounted.router, posts };
}

function type(name: string, value: string) {
  const field = get(`[name="${name}"]`) as HTMLInputElement;
  field.value = value;
  field.dispatchEvent(new Event('input'));
}
function choose(name: string, value: string) {
  (get(`input[name="${name}"][value="${value}"]`) as HTMLInputElement).click();
}
const labelled = (selector: string, label: string) =>
  all(selector).find((element) => text(element).includes(label));
const submitButton = () => get('button[type="submit"]') as HTMLButtonElement;

async function fillCustomer() {
  type('name', 'Maria Souza');
  type('phone', '11987654321');
  await settle();
}

async function tap() {
  submitButton().click();
  await settle();
  await settle();
}

let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warnings = vi.spyOn(console, 'warn');
  setActivePinia(createPinia());
});
afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.innerHTML = '';
  expect(warnings).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('abrir o checkout', () => {
  it('L9: com o carrinho vazio, volta para a loja', async () => {
    const { router } = await open('/checkout');

    // A loja é carregada sob demanda: a navegação termina um pouco depois.
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/'));
  });

  it('relê a loja ao abrir e mostra o resumo, com a máscara do telefone', async () => {
    addPizza();
    const { fetch, router } = await open('/checkout');

    expect(router.currentRoute.value.path).toBe('/checkout');
    // Uma para carregar a loja e outra para reler o estado dela ao abrir (pendência 3.2 da 002).
    expect(fetch.mock.calls.filter(([url]) => url.endsWith(STORE_PATH))).toHaveLength(2);
    expect(text(get('section.summary'))).toContain('Calabresa (inteira)');
    expect(text(get('section.summary'))).toContain('Prazo: 20–30 min');
    type('phone', '11987654321');
    await settle();
    expect((get('[name="phone"]') as HTMLInputElement).value).toBe('(11) 98765-4321');
  });

  it('L12: com duas unidades abertas há seletor; com uma, não', async () => {
    addPizza();
    const second = { ...pickupUnit(), id: '00000000-0000-7000-8000-000000000092', name: 'Centro' };
    await open('/checkout', { units: [pickupUnit(), second] });
    expect(all('select[name="unit"]')).toHaveLength(1);
    expect(all('select[name="unit"] option').map((option) => text(option))).toEqual([
      'Matriz',
      'Centro',
    ]);
    app?.unmount();
    document.body.innerHTML = '';

    await open('/checkout', {
      units: [pickupUnit(), { ...second, status: { ...second.status, open: false } }],
    });
    expect(all('select[name="unit"]')).toHaveLength(0);
  });
});

describe('L3: botão desligado', () => {
  it('abaixo do mínimo: o motivo na tela e nenhum POST', async () => {
    addPizza();
    const { posts } = await open('/checkout', { units: [pickupUnit({ minOrderCents: 10_000 })] });
    await fillCustomer();

    expect(submitButton().disabled).toBe(true);
    expect(text()).toContain('Pedido mínimo R$ 100,00');
    await tap();
    expect(posts()).toHaveLength(0);
  });

  it('loja fechada: aviso, motivo e nenhum POST', async () => {
    addPizza();
    const closed = pickupUnit({
      status: {
        open: false,
        paused: false,
        closesAt: null,
        opensAt: null,
        timeZone: 'America/Sao_Paulo',
      },
    });
    const { posts } = await open('/checkout', { units: [closed] });
    await fillCustomer();

    expect(submitButton().disabled).toBe(true);
    expect(text()).toContain('Estamos fechados');
    expect(text()).toContain('A loja está fechada agora');
    await tap();
    expect(posts()).toHaveLength(0);
  });
});

describe('fazer o pedido', () => {
  it('entrega por bairro, dinheiro com troco: o corpo do pedido', async () => {
    addPizza();
    const unit = pickupUnit({
      delivery: {
        mode: 'neighborhoods',
        feeCents: null,
        neighborhoods: [{ id: NEIGHBORHOOD, name: 'Centro', feeCents: 700 }],
        minutes: { min: 40, max: 60 },
      },
      payments: { cash: true, pix: true, credit: false, debit: false, mealVoucher: true },
    });
    const { posts } = await open('/checkout', {
      units: [unit],
      orders: () => json({ number: 3, trackingToken: TOKEN }, 201),
      track: () => json(trackedOrder(3)),
    });
    await fillCustomer();

    labelled('label:has(input[type="radio"])', 'Entrega')!.click();
    await settle();
    choose('neighborhood', NEIGHBORHOOD);
    type('street', 'Rua das Flores');
    type('number', '10');
    type('district', 'Centro');
    type('city', 'Campinas');
    type('state', 'SP');
    labelled('label:has(input[type="radio"])', 'Dinheiro')!.click();
    await settle();
    type('changeFor', '100');
    await settle();
    expect(text(get('section.summary'))).toContain('R$ 7,00');
    await tap();

    expect(posts()).toHaveLength(1);
    expect(posts()[0]).toMatchObject({
      unitId: unit.id,
      customer: { name: 'Maria Souza', phone: '(11) 98765-4321' },
      fulfillment: {
        type: 'delivery',
        neighborhoodId: NEIGHBORHOOD,
        address: {
          street: 'Rua das Flores',
          number: '10',
          district: 'Centro',
          city: 'Campinas',
          state: 'SP',
        },
      },
      payment: { method: 'cash', changeForCents: 10_000 },
    });
  });

  it('L6: sucesso grava o aparelho, esvazia o carrinho e mostra o número', async () => {
    addPizza();
    const { router } = await open('/checkout', {
      orders: () => json({ number: 12, trackingToken: TOKEN }, 201),
      track: () => json(trackedOrder(12)),
    });
    await fillCustomer();
    await tap();
    // A rota /pedido carrega a página sob demanda (import dinâmico). Em máquina lenta,
    // isso passa de poucas voltas do event loop: espera a navegação, não um número fixo.
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/pedido'));
    await vi.waitFor(() => expect(text(get('h1'))).toBe('Pedido #12'));

    expect(router.currentRoute.value.hash).toBe(`#${TOKEN}`);
    expect(JSON.parse(localStorage.getItem('ff.orders.v1')!)).toMatchObject([
      { token: TOKEN, number: 12 },
    ]);
    expect(JSON.parse(localStorage.getItem('ff.customer.v2')!)).toMatchObject({
      name: 'Maria Souza',
    });
    expect(localStorage.getItem('ff.cart.v2')).toBeNull();
  });

  it('L10: reabrir o checkout preenche os campos; "Não sou eu" limpa e apaga a chave', async () => {
    addPizza();
    await open('/checkout', {
      orders: () => json({ number: 1, trackingToken: TOKEN }, 201),
      track: () => json(trackedOrder(1)),
    });
    await fillCustomer();
    await tap();
    app?.unmount();
    document.body.innerHTML = '';

    setActivePinia(createPinia());
    addPizza();
    await open('/checkout');
    expect((get('[name="name"]') as HTMLInputElement).value).toBe('Maria Souza');
    expect((get('[name="phone"]') as HTMLInputElement).value).toBe('(11) 98765-4321');

    labelled('button', 'Não sou eu')!.click();
    await settle();

    expect((get('[name="name"]') as HTMLInputElement).value).toBe('');
    expect((get('[name="phone"]') as HTMLInputElement).value).toBe('');
    expect(localStorage.getItem('ff.customer.v2')).toBeNull();
    expect(labelled('button', 'Não sou eu')).toBeUndefined();
  });
});

describe('endereço pelo CEP (spec 025)', () => {
  const JARDIM = '00000000-0000-7000-8000-000000000502';
  const delivering = (): Unit =>
    pickupUnit({
      city: 'Campinas',
      state: 'SP',
      delivery: {
        mode: 'neighborhoods',
        feeCents: null,
        neighborhoods: [
          { id: NEIGHBORHOOD, name: 'Centro', feeCents: 700 },
          { id: JARDIM, name: 'Jardim São Paulo', feeCents: 900 },
        ],
        minutes: { min: 40, max: 60 },
      },
    });
  const cepResult = (district: string) =>
    json({
      postalCode: '13010100',
      street: 'Rua Barão de Jaguara',
      district,
      city: 'Campinas',
      state: 'SP',
      cityIbgeCode: '3509502',
      location: null,
    });
  const value = (name: string) => (get(`[name="${name}"]`) as HTMLInputElement).value;

  async function openDelivery(
    cep?: () => Response | Promise<Response>,
    area?: () => Response | Promise<Response>,
  ) {
    addPizza();
    const opened = await open('/checkout', {
      units: [delivering()],
      orders: () => json({ number: 3, trackingToken: TOKEN }, 201),
      track: () => json(trackedOrder(3)),
      ...(cep ? { cep } : {}),
      ...(area ? { area } : {}),
    });
    await fillCustomer();
    labelled('label:has(input[type="radio"])', 'Entrega')!.click();
    await settle();
    return opened;
  }

  const typeCep = async (cep: string) => {
    type('postalCode', cep);
    await settle();
    await settle();
  };

  it('o CEP preenche o endereço, marca a área sugerida e mostra a taxa', async () => {
    await openDelivery(() => cepResult('CENTRO'));
    expect(value('city')).toBe('Campinas');

    await typeCep('13010100');

    expect(value('postalCode')).toBe('13010-100');
    expect(value('street')).toBe('Rua Barão de Jaguara');
    expect(value('district')).toBe('CENTRO');
    expect(
      (get(`input[name="neighborhood"][value="${NEIGHBORHOOD}"]`) as HTMLInputElement).checked,
    ).toBe(true);
    expect(text()).toContain('Sugerido pelo seu CEP');
    expect(text(get('section.summary'))).toContain('R$ 7,00');
    expect(document.activeElement).toBe(get('[name="number"]'));
  });

  it('bairro que não está na lista: avisa, não marca nada e o envio é barrado', async () => {
    const { posts } = await openDelivery(() => cepResult('Taquaral'));

    await typeCep('13010100');
    type('number', '10');
    await settle();

    expect(text()).toContain('O CEP diz Taquaral, que não está na lista');
    expect(all('input[name="neighborhood"]:checked')).toHaveLength(0);
    await tap();
    expect(posts()).toHaveLength(0);
    expect(text()).toContain('Escolha o bairro');
  });

  /** Digita rua, número e cidade e sai do Número, como o cliente faz. */
  async function typeAddress() {
    type('street', 'Rua A');
    type('city', 'Campinas');
    type('number', '10');
    (get('[name="number"]') as HTMLInputElement).dispatchEvent(
      new FocusEvent('focusout', { bubbles: true }),
    );
    await settle();
    await settle();
  }

  it('o ponto do endereço marca a área e avisa "Pelo seu endereço" (spec 030)', async () => {
    await openDelivery(undefined, () => json({ match: JARDIM }));

    await typeAddress();

    expect((get(`input[name="neighborhood"][value="${JARDIM}"]`) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(text()).toContain('Pelo seu endereço');
    expect(text(get('section.summary'))).toContain('R$ 9,00');
  });

  it('endereço fora de todos os contornos avisa, e o pedido ainda sai (spec 030)', async () => {
    const { posts } = await openDelivery(undefined, () => json({ outside: true }));

    await typeAddress();

    expect(text()).toContain('Seu endereço parece fora da área de entrega. Confira o bairro.');
    type('district', 'Centro');
    choose('neighborhood', NEIGHBORHOOD);
    await tap();
    expect(posts()).toHaveLength(1);
  });

  it('CEP fora do ar: avisa e o pedido sai só com os campos digitados', async () => {
    const { posts } = await openDelivery(() => Promise.reject(new TypeError('Failed to fetch')));

    await typeCep('13010100');
    expect(text()).toContain('Não foi possível buscar o CEP agora');
    labelled('button', 'Não sei o CEP')!.click();
    await settle();
    expect(all('[name="postalCode"]')).toHaveLength(0);
    type('street', 'Rua A');
    type('number', '5');
    type('district', 'Centro');
    choose('neighborhood', NEIGHBORHOOD);
    await tap();

    expect(posts()).toHaveLength(1);
    const { address } = posts()[0]!.fulfillment as { address: Record<string, string> };
    expect(address).toEqual({
      street: 'Rua A',
      number: '5',
      district: 'Centro',
      city: 'Campinas',
      state: 'SP',
    });
  });
});

describe('erros do envio', () => {
  it('L4: order_total_changed cota de novo, avisa, e só o segundo toque envia', async () => {
    const original = addPizza();
    const raised = {
      ...original,
      unitPriceCents: original.unitPriceCents + 500,
      totalCents: original.totalCents + 500,
    };
    let calls = 0;
    const { posts } = await open('/checkout', {
      orders: () =>
        calls++ === 0
          ? apiError(422, 'order_total_changed')
          : json({ number: 5, trackingToken: TOKEN }, 201),
      quote: () => json(raised),
      track: () => json(trackedOrder(5)),
    });
    await fillCustomer();
    await tap();

    expect(posts()).toHaveLength(1);
    expect(posts()[0]!.expectedTotalCents).toBe(original.totalCents);
    expect(text()).toContain('Os valores mudaram. Confira o total.');
    expect(text(submitButton())).toMatch(/^Confirmar pedido(\s|$)/);
    expect(text(get('section.summary'))).toContain('R$ 54,90');
    expect(useCartStore().items[0]!.quote.totalCents).toBe(raised.totalCents);

    await tap();

    expect(posts()).toHaveLength(2);
    expect(posts()[1]!.expectedTotalCents).toBe(raised.totalCents);
    await settle();
    expect(text(get('h1'))).toBe('Pedido #5');
  });

  it('L7: erro no item 0 marca só ele, e "Remover" tira só ele', async () => {
    addPizza(MENU_ID.calabresa);
    addPizza(MENU_ID.margherita);
    await open('/checkout', {
      orders: () =>
        json(
          {
            error: {
              code: 'product_sold_out',
              message: 'product_sold_out',
              details: [{ path: 'items.0', issue: 'product_sold_out' }],
            },
            requestId: 'req-1',
          },
          422,
        ),
    });
    await fillCustomer();
    await tap();

    const rows = all('.summary__item');
    expect(rows).toHaveLength(2);
    expect(text(rows[0])).toContain(ERRORS.product_sold_out.message);
    expect(text(rows[1])).not.toContain(ERRORS.product_sold_out.message);

    labelled('button', 'Remover')!.click();
    await settle();

    expect(useCartStore().count).toBe(1);
    expect(text(get('section.summary'))).toContain('Margherita');
    expect(text(get('section.summary'))).not.toContain('Calabresa');
  });

  it('L8: 429 mostra a mensagem de muitos pedidos', async () => {
    addPizza();
    await open('/checkout', { orders: () => apiError(429, 'too_many_attempts') });
    await fillCustomer();
    await tap();

    expect(text()).toContain('Muitos pedidos seguidos. Tente em alguns minutos.');
    expect(useCartStore().count).toBe(1);
  });

  it('um código da API mostra a mensagem do próprio código', async () => {
    addPizza();
    await open('/checkout', { orders: () => apiError(422, 'store_closed') });
    await fillCustomer();
    await tap();

    expect(text()).toContain(ERRORS.store_closed.message);
  });
});

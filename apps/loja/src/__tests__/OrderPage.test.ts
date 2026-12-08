// A página /pedido e o "Acompanhar pedido #N" da loja (pedidos/acompanhamento: T7 a T11).
// Só o fetch é falso: o api-client e o store-core são os de verdade.
import type { PublicOrder } from '@foodflow/contracts';
import { formatCents } from '@foodflow/store-core';
import { DEMO_CATALOG, FORNO_ALTO_STORE } from '@foodflow/store-core/testing';
import { createPinia, setActivePinia } from 'pinia';
import type { App as VueApp } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppRoot from '../App.vue';
import { all, apiError, fakeApi, get, json, mountPage, settle, text } from './helpers';

const TOKEN = 'A'.repeat(43);
const STORE_PATH = '/by-host/forno-alto.loja.localhost';

const order = (over: Partial<PublicOrder> = {}): PublicOrder => ({
  number: 12,
  status: 'pending',
  paymentStatus: 'pending',
  fulfillment: 'delivery',
  neighborhoodName: 'Jardim',
  items: [{ name: 'Calabresa', sizeName: 'Média', quantity: 1, totalCents: 4990 }],
  subtotalCents: 4990,
  deliveryFeeCents: 600,
  couponCode: null,
  discountCents: 0,
  totalCents: 5590,
  paymentMethod: 'cash',
  changeForCents: 10_000,
  pixPayload: null,
  minutes: { min: 40, max: 50 },
  statusReason: null,
  createdAt: '2026-01-01T12:00:00.000Z',
  acceptedAt: null,
  unit: { name: 'Matriz', phone: '1133334444' },
  ...over,
});

let app: VueApp | undefined;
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
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(path: string, track: () => Response | Promise<Response>) {
  const fetch = fakeApi({
    '/orders/track': track,
    [STORE_PATH]: () => json(FORNO_ALTO_STORE),
    '/pizza/catalog': () => json(DEMO_CATALOG),
  });
  const mounted = await mountPage(AppRoot, { path });
  app = mounted.app;
  await settle();
  await settle();
  const tracks = () => fetch.mock.calls.filter(([url]) => url.endsWith('/orders/track'));
  return { fetch, tracks, router: mounted.router };
}

describe('T7. atualiza sozinha', () => {
  it('15 s depois mostra o status novo; encerrado, não chama mais', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let current = order();
    const { tracks } = await open(`/pedido#${TOKEN}`, () => json(current));
    expect(text()).toContain('Aguardando o restaurante');

    current = order({ status: 'preparing', acceptedAt: '2026-01-01T12:01:00.000Z' });
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();
    expect(text()).toContain('Em preparo');

    current = order({ status: 'completed' });
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();
    expect(text()).toContain('Entregue');
    const calls = tracks().length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tracks()).toHaveLength(calls);
  });
});

describe('L6. desconto do cupom', () => {
  it('com cupom mostra a linha de desconto; sem cupom, nenhuma', async () => {
    await open(`/pedido#${TOKEN}`, () =>
      json(order({ couponCode: 'ABC10', discountCents: 600, totalCents: 4990 })),
    );
    expect(text()).toContain(`Desconto (ABC10)− ${formatCents(600).replace(/\s/g, ' ')}`);
    app?.unmount();
    document.body.innerHTML = '';

    await open(`/pedido#${TOKEN}`, () => json(order()));
    expect(text()).not.toContain('Desconto');
  });
});

describe('T8. Pix pendente', () => {
  it('mostra o payload, copia e lembra do WhatsApp', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await open(`/pedido#${TOKEN}`, () =>
      json(order({ paymentMethod: 'pix', changeForCents: null, pixPayload: '000201PIX' })),
    );

    expect((get('input[readonly]') as HTMLInputElement).value).toBe('000201PIX');
    expect(text()).toContain('Depois de pagar, envie o comprovante pelo WhatsApp do restaurante');
    all('button')
      .find((b) => ['Copiar', 'Copiar Enviando'].includes(text(b)))!
      .click();
    await settle();

    expect(writeText).toHaveBeenCalledWith('000201PIX');
    expect(text()).toContain('Copiado');
  });

  it('o resumo: itens, taxa, total, pagamento, troco e o telefone', async () => {
    await open(`/pedido#${TOKEN}`, () => json(order()));

    expect(text()).toContain('Previsão: 40–50 min');
    expect(text()).toContain('Média');
    expect(text()).toContain('Dinheiro');
    expect(text()).toContain('Troco para');
    expect((get('a[href^="tel:"]') as HTMLAnchorElement).getAttribute('href')).toBe(
      'tel:+551133334444',
    );
  });
});

describe('T9. recusado e não encontrado', () => {
  it('o motivo do pedido recusado', async () => {
    await open(`/pedido#${TOKEN}`, () =>
      json(order({ status: 'rejected', statusReason: 'Sem entregador hoje' })),
    );

    expect(text()).toContain('Pedido recusado');
    expect(text()).toContain('Sem entregador hoje');
  });

  it('token com 404: "Pedido não encontrado"', async () => {
    await open(`/pedido#${TOKEN}`, () => apiError(404, 'not_found'));

    expect(text(get('h1'))).toBe('Pedido não encontrado');
    expect(text()).toContain('Voltar à loja');
  });

  it('sem fragmento: "Pedido não encontrado", sem chamada', async () => {
    const { tracks } = await open('/pedido', () => json(order()));

    expect(text(get('h1'))).toBe('Pedido não encontrado');
    expect(tracks()).toHaveLength(0);
  });
});

describe('T10. o token no header', () => {
  it('a chamada vai para …/orders/track com x-order-token, e a URL não tem o token', async () => {
    const { tracks } = await open(`/pedido#${TOKEN}`, () => json(order()));

    const [call] = tracks();
    const [url, init] = call!;
    expect(url).toBe(`/api/public/stores/by-host/forno-alto.loja.localhost/orders/track`);
    expect(url).not.toContain(TOKEN);
    expect(init?.headers).toEqual({ 'x-order-token': TOKEN });
  });
});

describe('T11. "Acompanhar pedido #N" na loja', () => {
  const save = (createdAt = new Date().toISOString()) =>
    localStorage.setItem('ff.orders.v1', JSON.stringify([{ token: TOKEN, number: 12, createdAt }]));
  const link = () => all('a').find((a) => text(a).startsWith('Acompanhar pedido'));

  it('com o pedido aberto, mostra o link para /pedido#token', async () => {
    save();
    await open('/', () => json(order()));

    expect(text(link())).toBe('Acompanhar pedido #12');
    expect(link()?.getAttribute('href')).toBe(`/pedido#${TOKEN}`);
  });

  it.each(['completed', 'cancelled'] as const)('pedido %s: sem link', async (status) => {
    save();
    await open('/', () => json(order({ status })));

    expect(link()).toBeUndefined();
  });

  it('404: sem link, e o token sai do aparelho', async () => {
    save();
    await open('/', () => apiError(404, 'not_found'));

    expect(link()).toBeUndefined();
    expect(JSON.parse(localStorage.getItem('ff.orders.v1')!)).toEqual([]);
  });

  it('pedido com mais de 24 h: nem consulta', async () => {
    save(new Date(Date.now() - 25 * 3_600_000).toISOString());
    const { tracks } = await open('/', () => json(order()));

    expect(link()).toBeUndefined();
    expect(tracks()).toHaveLength(0);
  });
});

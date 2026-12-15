// useOrderTracking: a consulta de 15 s, o fim dela e as falhas. Só o fetch é falso.
import type { PublicOrder } from '@foodflow/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useOrderTracking } from '../src/index.js';
import { apiError, fakeApi, json } from '../testing/index.js';

const TOKEN = 'A'.repeat(43);
const order = (over: Partial<PublicOrder> = {}): PublicOrder => ({
  number: 3,
  status: 'pending',
  paymentStatus: 'pending',
  fulfillment: 'pickup',
  neighborhoodName: null,
  items: [],
  subtotalCents: 1000,
  deliveryFeeCents: 0,
  couponCode: null,
  discountCents: 0,
  totalCents: 1000,
  paymentMethod: 'cash',
  changeForCents: null,
  pixPayload: null,
  minutes: { min: 20, max: 30 },
  statusReason: null,
  createdAt: '2026-01-01T12:00:00.000Z',
  acceptedAt: null,
  unit: { name: 'Matriz', phone: null },
  ...over,
});

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function start() {
  const scope = effectScope();
  const tracking = scope.run(() => useOrderTracking(TOKEN))!;
  return { scope, tracking };
}

describe('useOrderTracking', () => {
  it('consulta a cada 15 s e para quando o pedido encerra', async () => {
    const answers = [order(), order({ status: 'completed' })];
    const fetch = fakeApi({ '/orders/track': () => json(answers.shift() ?? order()) });
    const { tracking } = start();

    await tracking.load();
    expect(tracking.state.value).toBe('ready');
    await vi.advanceTimersByTimeAsync(15_000);
    expect(tracking.order.value?.status).toBe('completed');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('aba escondida: não consulta; ao voltar, consulta na hora', async () => {
    const fetch = fakeApi({ '/orders/track': () => json(order()) });
    const { scope, tracking } = start();
    await tracking.load();

    setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledTimes(1);

    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(2);
    scope.stop();
  });

  it('o intervalo some com o escopo', async () => {
    const fetch = fakeApi({ '/orders/track': () => json(order()) });
    const { scope, tracking } = start();
    await tracking.load();

    scope.stop();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('falha com o pedido na tela: mantém, avisa e segue consultando', async () => {
    let fail = false;
    const fetch = fakeApi({
      '/orders/track': () => (fail ? apiError(500, 'internal') : json(order())),
    });
    const { tracking } = start();
    await tracking.load();

    fail = true;
    await vi.advanceTimersByTimeAsync(15_000);
    expect(tracking.offline.value).toBe(true);
    expect(tracking.order.value?.number).toBe(3);

    fail = false;
    await vi.advanceTimersByTimeAsync(15_000);
    expect(tracking.offline.value).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('falha antes da primeira resposta é erro; 404 é not-found; sem token não chama', async () => {
    const fetch = fakeApi({ '/orders/track': () => apiError(500, 'internal') });
    const first = start();
    await first.tracking.load();
    expect(first.tracking.state.value).toBe('error');

    const missing = fakeApi({ '/orders/track': () => apiError(404, 'not_found') });
    const second = start();
    await second.tracking.load();
    expect(second.tracking.state.value).toBe('not-found');
    expect(missing).toHaveBeenCalledTimes(1);

    const none = fakeApi({});
    const empty = effectScope().run(() => useOrderTracking(''))!;
    await empty.load();
    expect(empty.state.value).toBe('not-found');
    expect(none).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

// O acompanhamento (pedidos/acompanhamento: T1 a T5). O token vai no header, nunca no caminho.
import { PublicOrder } from '@foodflow/contracts';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { createTestApp, captureLogger } from '../../../../test/http.js';
import { loggedPath } from '../../../platform/http/middlewares/request-id.js';
import {
  errorOf,
  inTenant,
  newToken,
  orderStore,
  postOrder,
  readyOrder,
  type OrderStore,
} from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

const SECRET = 's3gredo';

async function track(
  host: string,
  token: string | null,
  logger?: ReturnType<typeof captureLogger>['logger'],
) {
  const { app } = createTestApp({
    config: { originSecret: SECRET },
    ...(logger ? { logger } : {}),
  });
  return app.request(`/api/public/stores/by-host/${host}/orders/track`, {
    headers: { 'x-origin-secret': SECRET, ...(token === null ? {} : { 'x-order-token': token }) },
  });
}

/** Faz um pedido de entrega com Pix e devolve o token. */
async function placed(store: OrderStore) {
  const body = await readyOrder(store);
  expect((await postOrder(store.host, body)).status).toBe(201);
  return body;
}

const setOrder = (store: OrderStore, set: Record<string, unknown>) =>
  inTenant(store.tenant.id, (tx) => tx.updateTable('orders').set(set).execute());

describe('T1. o pedido pelo token', () => {
  it('200, passa no PublicOrder e não tem dados do cliente', async () => {
    const store = await orderStore();
    const body = await placed(store);

    const res = await track(store.host, body.trackingToken);

    expect(res.status).toBe(200);
    const text = await res.text();
    const order = PublicOrder.parse(JSON.parse(text));
    expect(order).toMatchObject({
      number: 1,
      status: 'pending',
      fulfillment: 'delivery',
      neighborhoodName: 'Jardim',
      totalCents: body.expectedTotalCents,
      deliveryFeeCents: 600,
      minutes: { min: 45, max: 70 },
    });
    expect(order.items.map((item) => item.sizeName)).toEqual(['Média', 'Lata 350 ml']);
    expect(order.unit.name).toBe('Matriz');
    for (const secret of ['11987654321', 'Maria', 'Souza', 'Rua das Flores', 'Apto']) {
      expect(text).not.toContain(secret);
    }
  });
});

describe('T2. token que não vale', () => {
  it('de outro tenant e inventado: 404; fora do formato e ausente: 400', async () => {
    const store = await orderStore();
    const other = await orderStore();
    const otherBody = await placed(other);
    await placed(store);

    expect((await errorOf(await track(store.host, otherBody.trackingToken))).code).toBe(
      'not_found',
    );
    const invented = await track(store.host, newToken());
    expect(invented.status).toBe(404);
    const bad = await track(store.host, 'curto');
    expect(await errorOf(bad)).toMatchObject({ status: 400, code: 'validation_failed' });
    expect(JSON.stringify(await errorOf(await track(store.host, 'curto')))).not.toContain('curto');
    expect((await track(store.host, null)).status).toBe(400);
  });
});

describe('T3. o Pix só enquanto vale', () => {
  it('pendente e aberto: o payload; pago ou encerrado: nulo', async () => {
    const store = await orderStore();
    const body = await placed(store);
    const token = body.trackingToken;

    const open = PublicOrder.parse(await (await track(store.host, token)).json());
    expect(open.pixPayload).toContain('PED1');

    await setOrder(store, { paymentStatus: 'paid', paidAt: sql`now()` });
    const paid = PublicOrder.parse(await (await track(store.host, token)).json());
    expect(paid.pixPayload).toBeNull();

    await setOrder(store, { paymentStatus: 'pending', paidAt: null });
    await setOrder(store, {
      status: 'cancelled',
      statusReason: 'Sem entregador',
      finishedAt: sql`now()`,
    });
    const closed = PublicOrder.parse(await (await track(store.host, token)).json());
    expect(closed).toMatchObject({ pixPayload: null, statusReason: 'Sem entregador' });
  });
});

describe('T4. o token fora do log', () => {
  it('nenhuma linha leva o token; o caminho do token vira :token', async () => {
    const store = await orderStore();
    const body = await placed(store);
    const { logger, lines } = captureLogger();

    expect((await track(store.host, body.trackingToken, logger)).status).toBe(200);
    // Um token no caminho também não chega ao log.
    const { app } = createTestApp({ config: { originSecret: SECRET }, logger });
    await app.request(`/api/public/stores/by-host/${store.host}/orders/${body.trackingToken}`, {
      headers: { 'x-origin-secret': SECRET },
    });

    expect(JSON.stringify(lines())).not.toContain(body.trackingToken);
    expect(lines().some((line) => line.route?.toString().endsWith('/orders/track'))).toBe(true);
  });

  it('loggedPath', () => {
    const base = '/api/public/stores/by-host/a.loja.localhost/orders';
    expect(loggedPath(`${base}/abc`)).toBe(`${base}/:token`);
    expect(loggedPath(`${base}/track`)).toBe(`${base}/track`);
    expect(loggedPath(base)).toBe(base);
    expect(loggedPath('/api/health')).toBe('/api/health');
  });
});

describe('T5. sem cache', () => {
  it('200 e 404 respondem no-store', async () => {
    const store = await orderStore();
    const body = await placed(store);

    expect((await track(store.host, body.trackingToken)).headers.get('cache-control')).toBe(
      'no-store',
    );
    const missing = await track(store.host, newToken());
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe('no-store');
  });
});

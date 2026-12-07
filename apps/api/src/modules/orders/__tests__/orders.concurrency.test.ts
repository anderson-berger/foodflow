// Concorrência do pedido: pool maior para as transações disputarem as mesmas linhas
// (pedidos/api-checkout: C8 ao mesmo tempo, C12 e C13; spec 002, 5.1).
import type { DB } from '@foodflow/db';
import { sql, type Transaction } from 'kysely';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { testConfig } from '../../../../test/http.js';
import { closeDb, getDb, initDb } from '../../../platform/db/kysely.js';
import {
  countersOf,
  errorOf,
  eventsOfType,
  inTenant,
  orderStore,
  ordersOf,
  postOrder,
  readyOrder,
  totalOf,
  validOrder,
  type OrderStore,
  type PostOptions,
} from './fixtures.js';

vi.setConfig({ testTimeout: 60_000 });

beforeAll(async () => {
  await closeDb();
  initDb({ ...testConfig().db, max: 10 });
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class Rollback extends Error {}

/**
 * Abre uma transação de teste com o tenant, faz `work` e a deixa aberta. Com ela aberta,
 * dispara o pedido e confirma que ele espera. Depois fecha a transação (commit ou rollback)
 * e devolve a resposta do pedido.
 */
async function orderWaitingFor(
  store: OrderStore,
  body: unknown,
  work: (trx: Transaction<DB>) => Promise<void>,
  end: 'commit' | 'rollback',
  options: PostOptions = {},
): Promise<Response> {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  let ready!: () => void;
  const isReady = new Promise<void>((resolve) => (ready = resolve));

  const held = getDb()
    .transaction()
    .execute(async (trx) => {
      await sql`select set_config('app.tenant_id', ${store.tenant.id}, true)`.execute(trx);
      await work(trx);
      ready();
      await released;
      if (end === 'rollback') throw new Rollback();
    })
    .catch((error: unknown) => {
      if (!(error instanceof Rollback)) throw error;
    });
  await isReady;

  const posting = postOrder(store.host, body, options);
  let settled = false;
  void posting.then(() => (settled = true));
  await sleep(200);
  // Esperando a trava: nem respondeu nem gravou.
  expect(settled).toBe(false);

  release();
  await held;
  return posting;
}

describe('C12. pedido contra pausa e troca de turnos', () => {
  it('pausa confirmada: o pedido que esperava recebe store_closed e nada é gravado', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);

    const res = await orderWaitingFor(
      store,
      body,
      async (trx) => {
        await sql`select id from units where id = ${store.unitId} for update`.execute(trx);
        await sql`update units set paused_until = now() + interval '1 hour'
                  where id = ${store.unitId}`.execute(trx);
      },
      'commit',
    );

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'store_closed' });
    await expect(ordersOf(store.tenant.id)).resolves.toEqual([]);
    await expect(countersOf(store.tenant.id)).resolves.toEqual([]);
  });

  it('pausa desfeita (rollback): o pedido que esperava grava', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);

    const res = await orderWaitingFor(
      store,
      body,
      async (trx) => {
        await sql`select id from units where id = ${store.unitId} for update`.execute(trx);
        await sql`update units set paused_until = now() + interval '1 hour'
                  where id = ${store.unitId}`.execute(trx);
      },
      'rollback',
    );

    expect(res.status).toBe(201);
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
  });

  it('turnos trocados: o pedido que esperava a trava recebe store_closed', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);

    const res = await orderWaitingFor(
      store,
      body,
      async (trx) => {
        // O mesmo advisory lock do lockUnitOperationRow.
        await sql`select pg_advisory_xact_lock(hashtextextended(${`unit-operation:${store.unitId}`}, 0))`.execute(
          trx,
        );
        await sql`delete from unit_shifts where unit_id = ${store.unitId}`.execute(trx);
      },
      'commit',
    );

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'store_closed' });
    await expect(ordersOf(store.tenant.id)).resolves.toEqual([]);
  });
});

describe('C13. 20 pedidos simultâneos na mesma unidade', () => {
  it('números de 1 a 20, sem repetição', async () => {
    const store = await orderStore();
    const base = await readyOrder(store);

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        postOrder(store.host, {
          ...validOrder(store),
          expectedTotalCents: base.expectedTotalCents,
          // Um telefone por pedido: o limite é de 10 por hora por telefone.
          customer: { name: 'Maria Souza', phone: `1198765${String(1000 + i)}` },
        }),
      ),
    );

    expect(responses.map((res) => res.status)).toEqual(Array(20).fill(201));
    const numbers = (await ordersOf(store.tenant.id)).map((order) => order.number);
    expect(numbers).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    await expect(countersOf(store.tenant.id)).resolves.toMatchObject([{ lastNumber: 20 }]);
  });
});

describe('C8. mesma idempotencyKey ao mesmo tempo', () => {
  it('um pedido só: um 201 e o resto 200 com o mesmo número e token', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);

    const responses = await Promise.all(
      Array.from({ length: 6 }, () => postOrder(store.host, body)),
    );

    const statuses = responses.map((res) => res.status).sort();
    expect(statuses).toEqual([200, 200, 200, 200, 200, 201]);
    const bodies = await Promise.all(responses.map((res) => res.json()));
    for (const json of bodies) {
      expect(json).toEqual({ number: 1, trackingToken: body.trackingToken });
    }
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
    await expect(eventsOfType(store.tenant.id, 'order.created')).resolves.toHaveLength(1);
  });
});

/**
 * A repetição que chega antes de o primeiro envio terminar. O pedido já existe com outra
 * chave; a transação de teste troca a chave para a do reenvio e só confirma depois que o
 * reenvio passou da primeira leitura e está esperando.
 */
async function firstSendUnderAnotherKey(store: OrderStore) {
  const body = await readyOrder(store);
  expect((await postOrder(store.host, body)).status).toBe(201);
  const retry = { ...body, idempotencyKey: crypto.randomUUID() };
  const publishKey = (trx: Transaction<DB>) =>
    sql`update orders set idempotency_key = ${retry.idempotencyKey}
        where idempotency_key = ${body.idempotencyKey}`.execute(trx);
  return { retry, publishKey };
}

describe('C22. repetição enquanto o primeiro envio ainda não terminou', () => {
  it('a loja fecha no meio: o reenvio devolve o pedido, não store_closed', async () => {
    const store = await orderStore();
    const { retry, publishKey } = await firstSendUnderAnotherKey(store);

    const res = await orderWaitingFor(
      store,
      retry,
      async (trx) => {
        await sql`select id from units where id = ${store.unitId} for update`.execute(trx);
        await sql`update units set paused_until = now() + interval '1 hour'
                  where id = ${store.unitId}`.execute(trx);
        await publishKey(trx);
      },
      'commit',
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ number: 1, trackingToken: retry.trackingToken });
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
  });

  it('o limite estoura no meio: o reenvio devolve o pedido, não 429', async () => {
    const store = await orderStore();
    const { retry, publishKey } = await firstSendUnderAnotherKey(store);
    const ip = '192.0.2.44';
    await postOrder(store.host, validOrder(store, { expectedTotalCents: 1 }), { ip });

    const res = await orderWaitingFor(
      store,
      retry,
      async (trx) => {
        await sql`update auth_throttle set failures = 20 where key = ${`order_ip:${ip}`}`.execute(
          trx,
        );
        await publishKey(trx);
      },
      'commit',
      { ip },
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ number: 1 });
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
  });
});

describe('E12 (V7). cupom com maxUses 1 e dois envios ao mesmo tempo', () => {
  it('um 201 e um 422 coupon_exhausted; um pedido só com o cupom', async () => {
    const store = await orderStore();
    await inTenant(store.tenant.id, (tx) =>
      tx
        .insertInto('coupons')
        .values({
          id: crypto.randomUUID(),
          tenantId: store.tenant.id,
          code: 'ABC10',
          kind: 'percent',
          percent: 10,
          maxUses: 1,
        })
        .execute(),
    );
    const expectedTotalCents = await totalOf(store, validOrder(store, { couponCode: 'ABC10' }));

    const responses = await Promise.all(
      ['11987654321', '11987654322'].map((phone) =>
        postOrder(
          store.host,
          validOrder(store, {
            couponCode: 'ABC10',
            customer: { name: 'Maria Souza', phone },
            expectedTotalCents,
          }),
        ),
      ),
    );

    expect(responses.map((res) => res.status).sort()).toEqual([201, 422]);
    const refused = responses.find((res) => res.status === 422)!;
    expect(await errorOf(refused)).toMatchObject({ code: 'coupon_exhausted' });
    const orders = await ordersOf(store.tenant.id);
    expect(orders).toHaveLength(1);
    expect(orders[0]!.couponCode).toBe('ABC10');
  });
});

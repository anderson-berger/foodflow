// O painel de pedidos (pedidos/api-painel: B1 a B5 e B7 a B10; a matriz B6 fica no outro arquivo).
import { randomUUID } from 'node:crypto';
import { StaffOrder, StaffOrderList, type Role } from '@foodflow/contracts';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { addMembership } from '../../../../test/factories.js';
import { authApp, createLogin, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import {
  addUnit,
  eventsOfType,
  inTenant,
  orderStore,
  ordersOf,
  postOrder,
  readyOrder,
  type OrderStore,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 60_000 });

/** Cria um membro do tenant, com o escopo de unidades dado, e devolve o cookie da sessão. */
async function signInMember(
  app: ReturnType<typeof authApp>,
  tenantId: string,
  role: Role,
  unitIds: string[] = [],
): Promise<string> {
  const account = await createLogin();
  const membershipId = await addMembership(tenantId, account.id, role);
  if (unitIds.length > 0) {
    await inTenant(tenantId, (tx) =>
      tx
        .insertInto('membershipUnits')
        .values(unitIds.map((unitId) => ({ tenantId, membershipId, unitId })))
        .execute(),
    );
  }
  return app.signIn(account.email);
}

type Status = StaffOrder['status'];

const phone = () => `119${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

/** Grava um pedido pelo checkout e devolve o id. Cada um com chave, token e telefone próprios. */
async function place(store: OrderStore, over: Record<string, unknown> = {}): Promise<string> {
  const body = await readyOrder(store, {
    customer: { name: 'Maria Souza', phone: phone() },
    ...over,
  });
  const res = await postOrder(store.host, body);
  expect(res.status).toBe(201);
  const row = (await ordersOf(store.tenant.id)).find(
    (o) => o.idempotencyKey === body.idempotencyKey,
  );
  return row!.id;
}

/** Um pedido de retirada na unidade dada. */
const placePickup = (store: OrderStore, unitId: string) =>
  place(store, { unitId, fulfillment: { type: 'pickup' } });

/** Leva o pedido a um status por SQL, com o que os checks da migration pedem. */
async function force(
  store: OrderStore,
  id: string,
  status: Status,
  extra: { finishedAgo?: string } = {},
): Promise<void> {
  const final = status === 'completed' || status === 'rejected' || status === 'cancelled';
  const accepted = !['pending', 'rejected', 'cancelled'].includes(status);
  await inTenant(store.tenant.id, (tx) =>
    tx
      .updateTable('orders')
      .set({
        status,
        acceptedAt: accepted ? sql<Date>`now()` : null,
        finishedAt: final ? sql<Date>`now() - ${extra.finishedAgo ?? '0 seconds'}::interval` : null,
        statusReason: status === 'rejected' || status === 'cancelled' ? 'Motivo de teste' : null,
      })
      .where('id', '=', id)
      .execute(),
  );
}

const rowOf = (store: OrderStore, id: string) =>
  inTenant(store.tenant.id, (tx) =>
    tx.selectFrom('orders').selectAll().where('id', '=', id).executeTakeFirstOrThrow(),
  );

const eventsOfOrder = async (store: OrderStore, type: string, id: string) =>
  (await eventsOfType(store.tenant.id, type)).filter((e) => e.aggregateId === id);

async function setup() {
  const store = await orderStore();
  const app = authApp();
  const cookie = await signInMember(app, store.tenant.id, 'owner');
  const call = (method: 'GET' | 'POST', path: string, body?: unknown, as = cookie) =>
    app.request(path, { method, cookie: as, ...(body === undefined ? {} : { body }) });
  const status = (id: string, to: Status, version: number, more: object = {}) =>
    call('POST', `/staff/orders/${id}/status`, { version, to, ...more });
  const pay = (id: string, version: number, paid: boolean) =>
    call('POST', `/staff/orders/${id}/payment`, { version, paid });
  return { store, app, cookie, call, status, pay };
}

const parsed = async (res: Response) => StaffOrder.parse(await res.json());
const failure = async (res: Response) => ({ status: res.status, code: await errorCode(res) });

describe('B1. lista sem cursor', () => {
  it('traz os abertos e o encerrado há 1 h, da unidade pedida, com o cursor em ISO', async () => {
    const { store, call } = await setup();
    const other = await addUnit(store.tenant.id, 'Filial');
    const pending = await place(store);
    const accepted = await place(store);
    const recent = await place(store);
    const old = await place(store);
    await place(store); // continua aberto
    const elsewhere = await placePickup(store, other);
    await force(store, accepted, 'accepted');
    await force(store, recent, 'completed', { finishedAgo: '1 hour' });
    await force(store, old, 'completed', { finishedAgo: '13 hours' });

    const res = await call('GET', `/staff/units/${store.unitId}/orders`);

    expect(res.status).toBe(200);
    const list = StaffOrderList.parse(await res.json());
    const ids = list.orders.map((o) => o.id);
    expect(ids).toContain(pending);
    expect(ids).toContain(accepted);
    expect(ids).toContain(recent);
    expect(ids).not.toContain(old);
    expect(ids).not.toContain(elsewhere);
    expect(ids).toHaveLength(4);
    expect(list.orders.every((o) => o.unitId === store.unitId)).toBe(true);
    expect(list.orders.map((o) => o.number)).toEqual([...list.orders.map((o) => o.number)].sort());
    expect(new Date(list.cursor).toISOString()).toBe(list.cursor);
    // Os dados do cliente e os itens vêm inteiros, sem o corte do PublicOrder.
    expect(list.orders[0]!.items.length).toBeGreaterThan(0);
    expect(list.orders[0]!.pixPayload).toEqual(expect.any(String));
  });
});

describe('B2. lista com cursor', () => {
  it('sobrepõe 30 s: o pedido de 10 s antes do cursor vem; o de 40 s, não', async () => {
    const { store, call } = await setup();
    const near = await place(store);
    const far = await place(store);
    const first = StaffOrderList.parse(
      await (await call('GET', `/staff/units/${store.unitId}/orders`)).json(),
    );
    const cursor = first.cursor;
    const setUpdated = (id: string, seconds: number) =>
      inTenant(store.tenant.id, (tx) =>
        tx
          .updateTable('orders')
          .set({ updatedAt: sql<Date>`${cursor}::timestamptz - ${seconds + ' seconds'}::interval` })
          .where('id', '=', id)
          .execute(),
      );
    await setUpdated(near, 10);
    await setUpdated(far, 40);

    const res = await call(
      'GET',
      `/staff/units/${store.unitId}/orders?updatedSince=${encodeURIComponent(cursor)}`,
    );

    const ids = StaffOrderList.parse(await res.json()).orders.map((o) => o.id);
    expect(ids).toEqual([near]);
  });
});

describe('B3. aceitar', () => {
  it('com o version certo grava accepted_at e sobe o version; com o errado, 409', async () => {
    const { store, status } = await setup();
    const id = await place(store);

    const wrong = await status(id, 'accepted', 7);
    expect(await failure(wrong)).toEqual({ status: 409, code: 'version_conflict' });
    expect((await rowOf(store, id)).version).toBe(1);

    const res = await status(id, 'accepted', 1);
    expect(res.status).toBe(200);
    const order = await parsed(res);
    expect(order.status).toBe('accepted');
    expect(order.version).toBe(2);
    expect(order.acceptedAt).not.toBeNull();
  });

  it('a cozinha de outra unidade recebe 403, e não 404: a permissão vem antes de carregar', async () => {
    const store = await orderStore();
    const other = await addUnit(store.tenant.id, 'Filial');
    const app = authApp();
    const kitchen = await signInMember(app, store.tenant.id, 'kitchen', [store.unitId]);
    const id = await placePickup(store, other);

    const res = await app.request(`/staff/orders/${id}/status`, {
      method: 'POST',
      cookie: kitchen,
      body: { version: 1, to: 'accepted' },
    });

    expect(await failure(res)).toEqual({ status: 403, code: 'forbidden' });
    expect((await rowOf(store, id)).status).toBe('pending');
  });
});

describe('B4. transições inválidas', () => {
  it('devolve 422 order_transition_invalid nos quatro casos, sem gravar', async () => {
    const { store, status } = await setup();
    const skip = await place(store);
    const done = await place(store);
    const delivery = await place(store);
    const pending = await place(store);
    await force(store, done, 'completed');
    await force(store, delivery, 'preparing');

    const cases = [
      status(skip, 'preparing', 1),
      status(done, 'cancelled', 1, { reason: 'Mudou de ideia' }),
      status(delivery, 'ready', 1),
      status(pending, 'cancelled', 1, { reason: 'Cancelamento manual' }),
    ];
    for (const res of await Promise.all(cases)) {
      expect(await failure(res)).toEqual({ status: 422, code: 'order_transition_invalid' });
    }
    expect(await eventsOfType(store.tenant.id, 'order.status_changed')).toEqual([]);
    expect((await rowOf(store, pending)).status).toBe('pending');
  });
});

describe('B5. recusar sem motivo', () => {
  it('devolve 400', async () => {
    const { store, status } = await setup();
    const id = await place(store);

    const res = await status(id, 'rejected', 1);

    expect(await failure(res)).toEqual({ status: 400, code: 'validation_failed' });
    expect((await rowOf(store, id)).status).toBe('pending');
  });
});

describe('B7. fora do escopo e outro tenant', () => {
  it('o atendente de U1 recebe 404 nas quatro rotas com pedido e unidade de U2, e nada muda', async () => {
    const store = await orderStore();
    const u2 = await addUnit(store.tenant.id, 'Filial');
    const app = authApp();
    const cookie = await signInMember(app, store.tenant.id, 'attendant', [store.unitId]);
    const id = await placePickup(store, u2);
    const before = await rowOf(store, id);

    const calls: [string, string, unknown?][] = [
      ['GET', `/staff/units/${u2}/orders`],
      ['GET', `/staff/orders/${id}`],
      ['POST', `/staff/orders/${id}/status`, { version: 1, to: 'accepted' }],
      ['POST', `/staff/orders/${id}/payment`, { version: 1, paid: true }],
    ];
    for (const [method, path, body] of calls) {
      const res = await app.request(path, {
        method: method as 'GET' | 'POST',
        cookie,
        ...(body === undefined ? {} : { body }),
      });
      expect(await failure(res)).toEqual({ status: 404, code: 'not_found' });
    }

    expect(await rowOf(store, id)).toEqual(before);
    expect(await eventsOfOrder(store, 'order.status_changed', id)).toEqual([]);
    expect(await eventsOfOrder(store, 'order.payment_changed', id)).toEqual([]);
  });

  it('o dono de outro tenant recebe 404 nas quatro rotas, e nada muda', async () => {
    const store = await orderStore();
    const id = await place(store);
    const before = await rowOf(store, id);
    const app = authApp();
    const stranger = await orderStore();
    const cookie = await signInMember(app, stranger.tenant.id, 'owner');

    const calls: [string, string, unknown?][] = [
      ['GET', `/staff/units/${store.unitId}/orders`],
      ['GET', `/staff/orders/${id}`],
      ['POST', `/staff/orders/${id}/status`, { version: 1, to: 'accepted' }],
      ['POST', `/staff/orders/${id}/payment`, { version: 1, paid: true }],
    ];
    for (const [method, path, body] of calls) {
      const res = await app.request(path, {
        method: method as 'GET' | 'POST',
        cookie,
        ...(body === undefined ? {} : { body }),
      });
      expect(await failure(res)).toEqual({ status: 404, code: 'not_found' });
    }

    expect(await rowOf(store, id)).toEqual(before);
    expect(await eventsOfType(store.tenant.id, 'order.payment_changed')).toEqual([]);
  });

  it('um id inexistente também é 404', async () => {
    const { call } = await setup();
    expect(await failure(await call('GET', `/staff/orders/${randomUUID()}`))).toEqual({
      status: 404,
      code: 'not_found',
    });
  });
});

describe('B8. pagamento', () => {
  it('marca e desmarca, com paid_at e um evento em cada', async () => {
    const { store, pay } = await setup();
    const id = await place(store);

    const paid = await parsed(await pay(id, 1, true));
    expect(paid.paymentStatus).toBe('paid');
    expect(paid.paidAt).not.toBeNull();
    expect(paid.version).toBe(2);
    expect((await rowOf(store, id)).paidAt).not.toBeNull();

    const unpaid = await parsed(await pay(id, 2, false));
    expect(unpaid.paymentStatus).toBe('pending');
    expect(unpaid.paidAt).toBeNull();
    expect(unpaid.version).toBe(3);

    const events = await eventsOfOrder(store, 'order.payment_changed', id);
    expect(events.map((e) => (e.payload as { paid: boolean }).paid).sort()).toEqual([false, true]);
    expect(events[0]!.payload).toEqual(
      expect.objectContaining({ orderId: id, unitId: store.unitId, number: 1 }),
    );
  });

  it('marcar duas vezes com o version antigo devolve 200, sem gravar, sem evento e sem 409', async () => {
    const { store, pay } = await setup();
    const id = await place(store);
    await pay(id, 1, true);
    const before = await rowOf(store, id);

    const res = await pay(id, 1, true);

    expect(res.status).toBe(200);
    const order = await parsed(res);
    expect(order.version).toBe(2);
    expect(await rowOf(store, id)).toEqual(before);
    expect(await eventsOfOrder(store, 'order.payment_changed', id)).toHaveLength(1);
    // Desmarcar um pendente é o mesmo caso.
    const other = await place(store);
    const noop = await pay(other, 9, false);
    expect(noop.status).toBe(200);
    expect(await eventsOfOrder(store, 'order.payment_changed', other)).toEqual([]);
  });

  it('com o estado diferente e o version errado, 409', async () => {
    const { store, pay } = await setup();
    const id = await place(store);
    expect(await failure(await pay(id, 5, true))).toEqual({
      status: 409,
      code: 'version_conflict',
    });
  });

  it('vale também para pedido cancelado (S7)', async () => {
    const { store, pay } = await setup();
    const id = await place(store);
    await force(store, id, 'cancelled');
    const res = await pay(id, 1, true);
    expect(res.status).toBe(200);
    expect((await parsed(res)).paymentStatus).toBe('paid');
  });
});

describe('B9. gravações de cada status', () => {
  it('aceitar com prazo novo troca o prazo', async () => {
    const { store, status } = await setup();
    const id = await place(store);

    const order = await parsed(await status(id, 'accepted', 1, { minutes: { min: 50, max: 70 } }));

    expect(order.minutes).toEqual({ min: 50, max: 70 });
    const row = await rowOf(store, id);
    expect([row.minutesMin, row.minutesMax]).toEqual([50, 70]);
  });

  it('aceitar sem prazo mantém o do retrato', async () => {
    const { store, status } = await setup();
    const id = await place(store);
    const before = await rowOf(store, id);
    const order = await parsed(await status(id, 'accepted', 1));
    expect(order.minutes).toEqual({ min: before.minutesMin, max: before.minutesMax });
  });

  it('cancelar um aceito grava o motivo e finished_at', async () => {
    const { store, status } = await setup();
    const id = await place(store);
    await force(store, id, 'accepted');

    const order = await parsed(await status(id, 'cancelled', 1, { reason: 'Faltou massa' }));

    expect(order.status).toBe('cancelled');
    expect(order.statusReason).toBe('Faltou massa');
    expect(order.finishedAt).not.toBeNull();
  });

  it('recusar grava o motivo e finished_at', async () => {
    const { store, status } = await setup();
    const id = await place(store);
    const order = await parsed(await status(id, 'rejected', 1, { reason: 'Fora da área' }));
    expect(order.statusReason).toBe('Fora da área');
    expect(order.finishedAt).not.toBeNull();
  });

  it('concluir grava finished_at', async () => {
    const { store, status } = await setup();
    const id = await place(store);
    await force(store, id, 'out_for_delivery');

    const order = await parsed(await status(id, 'completed', 1));

    expect(order.status).toBe('completed');
    expect(order.finishedAt).not.toBeNull();
    expect(order.statusReason).toBeNull();
  });
});

describe('B10. um evento por mudança de status', () => {
  it('leva from e to, sem dado pessoal', async () => {
    const { store, status } = await setup();
    const id = await place(store);

    await status(id, 'accepted', 1);
    await status(id, 'preparing', 2);
    await status(id, 'out_for_delivery', 3);
    await status(id, 'completed', 4);

    const events = await eventsOfOrder(store, 'order.status_changed', id);
    const payloads = events.map((e) => e.payload);
    expect(payloads).toHaveLength(4);
    for (const [from, to] of [
      ['pending', 'accepted'],
      ['accepted', 'preparing'],
      ['preparing', 'out_for_delivery'],
      ['out_for_delivery', 'completed'],
    ]) {
      expect(payloads).toContainEqual({ orderId: id, unitId: store.unitId, number: 1, from, to });
    }
    const text = JSON.stringify(events.map((e) => e.payload));
    for (const secret of ['Maria', 'Souza', 'Rua das Flores', 'Apto']) {
      expect(text).not.toContain(secret);
    }
    expect(text).not.toMatch(/\d{10,11}/);
  });
});

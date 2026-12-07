// O cupom no envio, no acompanhamento, no painel e na loja (pedidos/cupom: E1 a E11; spec 008).
import { PublicOrder, PublicStore, StaffOrder } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { addMembership } from '../../../../test/factories.js';
import { createTestApp } from '../../../../test/http.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { newId } from '../../../platform/ids.js';
import {
  errorOf,
  inTenant,
  orderStore,
  ordersOf,
  postOrder,
  readyOrder,
  totalOf,
  validOrder,
  countersOf,
  type OrderStore,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 60_000 });

const SECRET = 's3gredo';

/** Grava o cupom direto no banco. Sem campo, é o ABC10: 10%, sem mínimo, sem limite. */
async function addCoupon(store: OrderStore, over: Record<string, unknown> = {}): Promise<string> {
  const id = newId();
  await inTenant(store.tenant.id, (tx) =>
    tx
      .insertInto('coupons')
      .values({
        id,
        tenantId: store.tenant.id,
        code: 'ABC10',
        kind: 'percent',
        percent: 10,
        ...over,
      })
      .execute(),
  );
  return id;
}

const setCoupon = (store: OrderStore, id: string, set: Record<string, unknown>) =>
  inTenant(store.tenant.id, (tx) =>
    tx.updateTable('coupons').set(set).where('id', '=', id).execute(),
  );

/** Recusa ou cancela o pedido pelo banco (orders_reason_check pede o motivo). */
const finish = (store: OrderStore, number: number, status: 'rejected' | 'cancelled') =>
  inTenant(store.tenant.id, (tx) =>
    tx
      .updateTable('orders')
      .set({ status, statusReason: 'Sem motivo', finishedAt: new Date() })
      .where('number', '=', number)
      .execute(),
  );

/** O corpo com cupom; o total esperado é o do pedido sem o cupom, a menos que `over` o troque. */
const withCoupon = async (store: OrderStore, over: Record<string, unknown> = {}) => {
  const base = await readyOrder(store);
  return { ...base, couponCode: 'ABC10', ...over };
};

const track = (host: string, token: string) =>
  createTestApp({ config: { originSecret: SECRET } }).app.request(
    `/api/public/stores/by-host/${host}/orders/track`,
    { headers: { 'x-origin-secret': SECRET, 'x-order-token': token } },
  );

const getStore = (host: string) =>
  createTestApp().app.request(`/api/public/stores/by-host/${host}`);

describe('E1 (V6). cupom de 10% no Pix', () => {
  it('201 e grava o retrato, o desconto e o Pix com o total novo', async () => {
    const store = await orderStore();
    const couponId = await addCoupon(store);
    const body = await readyOrder(store, { couponCode: ' abc10 ' });

    const res = await postOrder(store.host, body);

    expect(res.status).toBe(201);
    const [order] = await ordersOf(store.tenant.id);
    const discount = Math.floor((order!.subtotalCents * 10) / 100);
    expect(order).toMatchObject({
      couponId,
      couponCode: 'ABC10',
      discountCents: discount,
      totalCents: order!.subtotalCents + order!.deliveryFeeCents - discount,
    });
    expect(order!.totalCents).toBe(body.expectedTotalCents);
    const amount = (order!.totalCents / 100).toFixed(2);
    expect(order!.pixPayload).toContain(`54${String(amount.length).padStart(2, '0')}${amount}`);
  });
});

describe('E2. total sem o desconto', () => {
  it('422 order_total_changed com o total novo no issue', async () => {
    const store = await orderStore();
    await addCoupon(store);
    const withDiscount = await totalOf(store, validOrder(store, { couponCode: 'ABC10' }));
    const body = await withCoupon(store);
    expect(body.expectedTotalCents).toBeGreaterThan(withDiscount);

    const err = await errorOf(await postOrder(store.host, body));

    expect(err).toMatchObject({ status: 422, code: 'order_total_changed' });
    expect(err.details).toEqual([{ path: 'totalCents', issue: String(withDiscount) }]);
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(0);
  });
});

describe('E3. abaixo do mínimo do cupom', () => {
  it('422 coupon_min_order com o mínimo no issue; nada gravado', async () => {
    const store = await orderStore();
    await addCoupon(store, { minOrderCents: 1_000_000 });

    const err = await errorOf(await postOrder(store.host, await withCoupon(store)));

    expect(err).toMatchObject({ status: 422, code: 'coupon_min_order' });
    expect(err.details).toEqual([{ path: 'minOrderCents', issue: '1000000' }]);
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(0);
    await expect(countersOf(store.tenant.id)).resolves.toHaveLength(0);
  });
});

describe('E4 (V10). cupom pausado antes do envio', () => {
  it('422 coupon_not_found; nada gravado; o número não é gasto', async () => {
    const store = await orderStore();
    const id = await addCoupon(store);
    expect((await postOrder(store.host, await readyOrder(store))).status).toBe(201);
    const body = await readyOrder(store, { couponCode: 'ABC10' });
    await setCoupon(store, id, { active: false });

    const err = await errorOf(await postOrder(store.host, body));

    expect(err).toMatchObject({ status: 422, code: 'coupon_not_found' });
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
    expect((await postOrder(store.host, await readyOrder(store))).status).toBe(201);
    expect((await ordersOf(store.tenant.id)).map((o) => o.number)).toEqual([1, 2]);
  });
});

describe('E5 (V8). o uso volta com o pedido recusado ou cancelado', () => {
  it('maxUses 1: depois de recusado e depois de cancelado, um pedido novo grava', async () => {
    const store = await orderStore();
    await addCoupon(store, { maxUses: 1 });
    // O total com o desconto vem antes do primeiro uso: depois, o cupom esgota.
    const expectedTotalCents = await totalOf(store, validOrder(store, { couponCode: 'ABC10' }));
    const send = (phone: string) =>
      postOrder(
        store.host,
        validOrder(store, {
          couponCode: 'ABC10',
          customer: { name: 'Maria Souza', phone },
          expectedTotalCents,
        }),
      );

    expect((await send('11987654321')).status).toBe(201);
    expect(await errorOf(await send('11987654322'))).toMatchObject({ code: 'coupon_exhausted' });

    await finish(store, 1, 'rejected');
    expect((await send('11987654322')).status).toBe(201);

    await finish(store, 2, 'cancelled');
    expect((await send('11987654323')).status).toBe(201);
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(3);
  });
});

describe('E6 (V9). primeiro pedido', () => {
  it('o telefone que já tem pedido recebe coupon_first_order_only', async () => {
    const store = await orderStore();
    await addCoupon(store, { firstOrderOnly: true });
    expect((await postOrder(store.host, await readyOrder(store))).status).toBe(201);

    const err = await errorOf(await postOrder(store.host, await withCoupon(store)));

    expect(err).toMatchObject({ status: 422, code: 'coupon_first_order_only' });
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
  });
});

/** Um pedido com o cupom, o `PublicOrder` e o `StaffOrder` dele. */
async function placedWithCoupon(store: OrderStore) {
  const body = await readyOrder(store, { couponCode: 'ABC10' });
  expect((await postOrder(store.host, body)).status).toBe(201);
  return body;
}

async function readBoth(store: OrderStore, token: string) {
  const [row] = await ordersOf(store.tenant.id);
  const app = authApp();
  const account = await createLogin();
  await addMembership(store.tenant.id, account.id, 'owner');
  const cookie = await app.signIn(account.email);
  const staff = await app.request(`/staff/orders/${row!.id}`, { cookie });
  const pub = await track(store.host, token);
  return {
    staff: StaffOrder.parse(await staff.json()),
    pub: PublicOrder.parse(await pub.json()),
  };
}

describe('E7 (V11). editar o cupom depois do pedido', () => {
  it('o pedido de 10% continua com o desconto de 10%', async () => {
    const store = await orderStore();
    const id = await addCoupon(store);
    const body = await placedWithCoupon(store);
    const [row] = await ordersOf(store.tenant.id);
    await setCoupon(store, id, { percent: 20 });

    const { staff, pub } = await readBoth(store, body.trackingToken);

    const discount = Math.floor((row!.subtotalCents * 10) / 100);
    expect(pub.discountCents).toBe(discount);
    expect(staff.discountCents).toBe(discount);
    expect(staff.couponCode).toBe('ABC10');
    expect(staff.totalCents).toBe(row!.totalCents);
  });
});

describe('E8. PublicOrder e StaffOrder com e sem cupom', () => {
  it('com cupom: o código e o desconto gravado; sem cupom: null e 0', async () => {
    const store = await orderStore();
    await addCoupon(store);
    const withIt = await placedWithCoupon(store);
    const without = await readyOrder(store);
    expect((await postOrder(store.host, without)).status).toBe(201);
    const [first, second] = await ordersOf(store.tenant.id);

    const a = await readBoth(store, withIt.trackingToken);
    expect(a.pub).toMatchObject({ couponCode: 'ABC10', discountCents: first!.discountCents });
    expect(a.staff).toMatchObject({ couponCode: 'ABC10', discountCents: first!.discountCents });
    expect(first!.discountCents).toBeGreaterThan(0);

    const app = authApp();
    const account = await createLogin();
    await addMembership(store.tenant.id, account.id, 'owner');
    const cookie = await app.signIn(account.email);
    const staff = StaffOrder.parse(
      await (await app.request(`/staff/orders/${second!.id}`, { cookie })).json(),
    );
    const pub = PublicOrder.parse(await (await track(store.host, without.trackingToken)).json());
    expect(pub).toMatchObject({ couponCode: null, discountCents: 0 });
    expect(staff).toMatchObject({ couponCode: null, discountCents: 0 });
  });
});

describe('E9. troco contra o total com desconto', () => {
  it('troco menor que o total sem desconto e maior que o com desconto: 201', async () => {
    const store = await orderStore();
    await addCoupon(store);
    const plain = await readyOrder(store, { payment: { method: 'cash' } });
    const discounted = await totalOf(
      store,
      validOrder(store, { payment: { method: 'cash' }, couponCode: 'ABC10' }),
    );
    const changeForCents = plain.expectedTotalCents - 1;
    expect(changeForCents).toBeGreaterThanOrEqual(discounted);
    const payment = { method: 'cash', changeForCents };

    const without = await postOrder(store.host, { ...plain, payment });
    expect(await errorOf(without)).toMatchObject({ code: 'change_too_small' });

    const res = await postOrder(store.host, {
      ...plain,
      payment,
      couponCode: 'ABC10',
      expectedTotalCents: discounted,
    });
    expect(res.status).toBe(201);
  });
});

describe('E10 (P14). repetição com o cupom pausado', () => {
  it('200 com o mesmo pedido, sem conferir o cupom de novo', async () => {
    const store = await orderStore();
    const id = await addCoupon(store);
    const body = await readyOrder(store, { couponCode: 'ABC10' });
    expect((await postOrder(store.host, body)).status).toBe(201);
    await setCoupon(store, id, { active: false });

    const res = await postOrder(store.host, body);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ number: 1, trackingToken: body.trackingToken });
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
  });
});

describe('E11 (V12, loja). featuredCoupon no PublicStore', () => {
  const featured = async (store: OrderStore) =>
    PublicStore.parse(await (await getStore(store.host)).json()).featuredCoupon;

  it('divulgado e valendo sai; pausado, expirado, esgotado e sem divulgado dão null', async () => {
    const store = await orderStore();
    expect(await featured(store)).toBeNull();

    const id = await addCoupon(store, { featured: true });
    expect(await featured(store)).toMatchObject({ code: 'ABC10', firstOrderOnly: false });

    await setCoupon(store, id, { active: false });
    expect(await featured(store)).toBeNull();

    await setCoupon(store, id, { active: true, endsOn: '2000-01-01' });
    expect(await featured(store)).toBeNull();

    await setCoupon(store, id, { endsOn: null, maxUses: 1 });
    expect(await featured(store)).not.toBeNull();
    expect(
      (await postOrder(store.host, await readyOrder(store, { couponCode: 'ABC10' }))).status,
    ).toBe(201);
    expect(await featured(store)).toBeNull();

    await setCoupon(store, id, { maxUses: null, featured: false });
    expect(await featured(store)).toBeNull();
  });
});

// Cancelamento automático (pedidos/cancelamento-automatico: N1, N2 e N5).
import { AUTO_CANCEL_REASON } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, createTestApp } from '../../../../test/http.js';
import { systemClock } from '../../../platform/clock.js';
import { createHandlers } from '../../../platform/outbox/handlers.js';
import { autoCancelDue } from '../orders.auto-cancel.js';
import { eventsOfType, inTenant, orderStore, ordersOf, postOrder, readyOrder } from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

/** Um pedido pending com o prazo de 10 min, e o evento de prazo lido do banco. */
async function pendingOrder() {
  const store = await orderStore();
  await inTenant(store.tenant.id, (tx) =>
    tx.updateTable('unitSettings').set({ autoCancelMinutes: 10 }).execute(),
  );
  const res = await postOrder(store.host, await readyOrder(store));
  expect(res.status).toBe(201);
  const [order] = await ordersOf(store.tenant.id);
  const [due] = await eventsOfType(store.tenant.id, 'order.auto_cancel_due');
  return { store, order: order!, due: due! };
}

const statusEvents = (tenantId: string) => eventsOfType(tenantId, 'order.status_changed');

describe('N1. pedido pending vence o prazo', () => {
  it('cancela com o motivo, finished_at, version + 1 e um order.status_changed', async () => {
    const { store, order, due } = await pendingOrder();

    await inTenant(store.tenant.id, (tx) => autoCancelDue(systemClock)(tx, due));

    const [after] = await ordersOf(store.tenant.id);
    expect(after).toMatchObject({
      status: 'cancelled',
      statusReason: AUTO_CANCEL_REASON,
      autoCancelled: true,
      version: order.version + 1,
    });
    expect(after!.finishedAt).not.toBeNull();
    const events = await statusEvents(store.tenant.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      aggregateId: order.id,
      payload: { orderId: order.id, from: 'pending', to: 'cancelled' },
    });
  });
});

describe('N2. idempotência', () => {
  it('pedido já aceito: nada muda', async () => {
    const { store, due } = await pendingOrder();
    await inTenant(store.tenant.id, (tx) =>
      tx.updateTable('orders').set({ status: 'accepted', acceptedAt: new Date() }).execute(),
    );
    const [before] = await ordersOf(store.tenant.id);

    await inTenant(store.tenant.id, (tx) => autoCancelDue(systemClock)(tx, due));

    await expect(ordersOf(store.tenant.id)).resolves.toEqual([before]);
    await expect(statusEvents(store.tenant.id)).resolves.toEqual([]);
  });

  it('rodando duas vezes: um só cancelled e um só evento', async () => {
    const { store, due } = await pendingOrder();
    const handler = autoCancelDue(systemClock);

    await inTenant(store.tenant.id, (tx) => handler(tx, due));
    const [first] = await ordersOf(store.tenant.id);
    await inTenant(store.tenant.id, (tx) => handler(tx, due));

    await expect(ordersOf(store.tenant.id)).resolves.toEqual([first]);
    await expect(statusEvents(store.tenant.id)).resolves.toHaveLength(1);
  });

  it('pedido inexistente: não faz nada', async () => {
    const { store, due } = await pendingOrder();
    const ghost = { ...due, payload: { orderId: '00000000-0000-4000-8000-000000000000' } };

    await inTenant(store.tenant.id, (tx) => autoCancelDue(systemClock)(tx, ghost));

    await expect(statusEvents(store.tenant.id)).resolves.toEqual([]);
  });
});

describe('N5. registro dos handlers', () => {
  it('tem order.auto_cancel_due com um handler, e unit.status_changed continua', () => {
    const handlers = createHandlers(
      captureLogger().logger,
      systemClock,
      createTestApp().imageStorage,
    );

    expect(handlers.get('order.auto_cancel_due')).toHaveLength(1);
    expect(handlers.has('unit.status_changed')).toBe(true);
  });
});

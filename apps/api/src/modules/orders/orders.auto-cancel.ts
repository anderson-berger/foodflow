// Handler do order.auto_cancel_due (spec 006, A3). Não importa o handlers.ts: ele importa este módulo.
import { AUTO_CANCEL_REASON } from '@foodflow/contracts';
import type { Clock } from '../../platform/clock.js';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { outbox } from '../../platform/outbox/append.js';
import type { OutboxEventRow } from '../../platform/outbox/outbox.repo.js';
import { orderStatusChanged } from './orders.events.js';
import { ordersStaffRepo as repo } from './orders.staff.repository.js';

/** A3. Idempotente: pedido que já saiu de pending (ou não existe) fica como está. */
export function autoCancelDue(
  clock: Clock,
): (tx: TenantTx, event: OutboxEventRow) => Promise<void> {
  return async (tx, event) => {
    const { orderId } = event.payload as { orderId: string };
    const order = await repo.findForUpdate(tx, orderId);
    if (!order || order.status !== 'pending') return;
    const finishedAt = await repo.dbNow(tx);
    await repo.update(tx, order.id, order.version, {
      status: 'cancelled',
      statusReason: AUTO_CANCEL_REASON,
      autoCancelled: true,
      finishedAt,
    });
    await outbox.append(tx, orderStatusChanged(order, 'pending', 'cancelled'), clock);
  };
}

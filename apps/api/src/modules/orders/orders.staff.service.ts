// Casos de uso do painel de pedidos (spec 006, 9.3). A permissão da rota vem da rota; o escopo de
// unidade, aqui, antes de qualquer leitura. Uma transação por caso de uso. Nada de HTTP.
import {
  FINAL_STATUSES,
  nextStatuses,
  permissionFor,
  ROLE_PERMISSIONS,
  type OrderStatus,
  type SetOrderStatusInput,
  type SetPaymentStatusInput,
  type StaffOrder,
  type StaffOrderList,
  type StaffOrderListQuery,
} from '@foodflow/contracts';
import { inUnitScope } from '../../platform/authz/unit-scope.js';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { outbox } from '../../platform/outbox/append.js';
import { orderPaymentChanged, orderStatusChanged } from './orders.events.js';
import { toStaffOrder } from './orders.staff.mapper.js';
import {
  ordersStaffRepo as repo,
  type OrderChanges,
  type StaffOrderRow,
} from './orders.staff.repository.js';

/** Pedido inexistente, de outro tenant ou de unidade fora do escopo: 404. */
async function lockOrder(ctx: ServiceContext, tx: TenantTx, id: string): Promise<StaffOrderRow> {
  const order = await repo.findForUpdate(tx, id);
  if (!order || !inUnitScope(ctx, order.unitId)) throw new AppError('not_found');
  return order;
}

/** O pedido como está agora, já com os itens e a unidade. */
async function loadStaffOrder(tx: TenantTx, row: StaffOrderRow): Promise<StaffOrder> {
  const [order] = await loadStaffOrders(tx, [row]);
  return order!;
}

async function loadStaffOrders(tx: TenantTx, rows: StaffOrderRow[]): Promise<StaffOrder[]> {
  if (rows.length === 0) return [];
  const items = await repo.listItems(
    tx,
    rows.map((row) => row.id),
  );
  const unitIds = [...new Set(rows.map((row) => row.unitId))];
  const units = new Map<string, { name: string; phone: string | null }>();
  for (const unitId of unitIds) units.set(unitId, (await repo.unitInfo(tx, unitId))!);
  return rows.map((row) =>
    toStaffOrder(
      row,
      items.filter((item) => item.orderId === row.id),
      units.get(row.unitId)!,
    ),
  );
}

export function listOrders(
  ctx: ServiceContext,
  unitId: string,
  { updatedSince }: StaffOrderListQuery,
): Promise<StaffOrderList> {
  if (!inUnitScope(ctx, unitId)) return Promise.reject(new AppError('not_found'));
  return withTenant(ctx, async (tx) => {
    if (!(await repo.unitExists(tx, unitId))) throw new AppError('not_found');
    // O cursor sai antes da lista, na mesma transação: o que mudar depois entra na próxima.
    const cursor = await repo.dbNow(tx);
    const rows = await repo.list(tx, unitId, updatedSince ? new Date(updatedSince) : undefined);
    return { orders: await loadStaffOrders(tx, rows), cursor: cursor.toISOString() };
  });
}

export function getOrder(ctx: ServiceContext, id: string): Promise<StaffOrder> {
  return withTenant(ctx, async (tx) => {
    const order = await repo.findById(tx, id);
    if (!order || !inUnitScope(ctx, order.unitId)) throw new AppError('not_found');
    return loadStaffOrder(tx, order);
  });
}

/** Ordem: permissão do destino (S2), 404, versão (S4), transição (S1), gravação e evento. */
export function setOrderStatus(
  ctx: ServiceContext,
  id: string,
  input: SetOrderStatusInput,
): Promise<StaffOrder> {
  const { to } = input;
  if (!ROLE_PERMISSIONS[ctx.role].includes(permissionFor(to))) {
    return Promise.reject(new AppError('forbidden'));
  }
  return withTenant(ctx, async (tx) => {
    const order = await lockOrder(ctx, tx, id);
    if (order.version !== input.version) throw new AppError('version_conflict');
    const from = order.status as OrderStatus;
    const allowed = nextStatuses({
      status: from,
      fulfillment: order.fulfillment as 'delivery' | 'pickup',
    });
    if (!allowed.includes(to)) throw new AppError('order_transition_invalid');

    // now() vale o da transação: o mesmo do updated_at.
    const dbNow = await repo.dbNow(tx);
    const changes: OrderChanges = { status: to };
    if (to === 'accepted') {
      changes.acceptedAt = dbNow;
      if (input.minutes) {
        changes.minutesMin = input.minutes.min;
        changes.minutesMax = input.minutes.max;
      }
    }
    if (FINAL_STATUSES.includes(to)) changes.finishedAt = dbNow;
    if (to === 'rejected' || to === 'cancelled') changes.statusReason = input.reason ?? null;

    await repo.update(tx, id, order.version, changes);
    await outbox.append(tx, orderStatusChanged(order, from, to), ctx.clock);
    return loadStaffOrder(tx, (await repo.findById(tx, id))!);
  });
}

/** S6 e S7. Já no estado pedido: devolve o pedido, sem gravar, antes de olhar o `version`. */
export function setPaymentStatus(
  ctx: ServiceContext,
  id: string,
  { version, paid }: SetPaymentStatusInput,
): Promise<StaffOrder> {
  return withTenant(ctx, async (tx) => {
    const order = await lockOrder(ctx, tx, id);
    if ((order.paymentStatus === 'paid') === paid) return loadStaffOrder(tx, order);
    if (order.version !== version) throw new AppError('version_conflict');

    await repo.update(tx, id, order.version, {
      paymentStatus: paid ? 'paid' : 'pending',
      paidAt: paid ? await repo.dbNow(tx) : null,
    });
    await outbox.append(tx, orderPaymentChanged(order, paid), ctx.clock);
    return loadStaffOrder(tx, (await repo.findById(tx, id))!);
  });
}

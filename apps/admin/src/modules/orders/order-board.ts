// Regras do painel de pedidos (spec 006, seção 11.1). Sem Vue, sem api, sem relógio do aparelho.
import {
  FINAL_STATUSES,
  type OrderStatus,
  type PaymentMethod,
  type StaffOrder,
} from '@foodflow/contracts';

export type BoardColumn = 'new' | 'in_progress' | 'ready' | 'closed';

export const COLUMN_TITLES: Record<BoardColumn, string> = {
  new: 'Novos',
  in_progress: 'Em andamento',
  ready: 'Prontos e em entrega',
  closed: 'Encerrados',
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Dinheiro',
  pix: 'Pix',
  credit: 'Cartão de crédito',
  debit: 'Cartão de débito',
  meal_voucher: 'Vale-refeição',
};

const CLOSED_KEEP_MS = 12 * 60 * 60 * 1000;

const COLUMNS: Record<OrderStatus, BoardColumn> = {
  pending: 'new',
  accepted: 'in_progress',
  preparing: 'in_progress',
  ready: 'ready',
  out_for_delivery: 'ready',
  completed: 'closed',
  rejected: 'closed',
  cancelled: 'closed',
};

/** Junta a resposta ao que já está na tela: por id, fica a versão maior (decisão 108). */
export function mergeOrders(current: StaffOrder[], incoming: StaffOrder[]): StaffOrder[] {
  const byId = new Map(current.map((order) => [order.id, order]));
  for (const order of incoming) {
    const known = byId.get(order.id);
    if (!known || order.version > known.version) byId.set(order.id, order);
  }
  return [...byId.values()];
}

const isClosed = (order: StaffOrder) => FINAL_STATUSES.includes(order.status);

/** Tira os encerrados com finishedAt antes de now − 12 h. Abertos nunca saem. */
export function pruneClosed(orders: StaffOrder[], now: string): StaffOrder[] {
  const limit = Date.parse(now) - CLOSED_KEEP_MS;
  return orders.filter(
    (order) => !isClosed(order) || !order.finishedAt || Date.parse(order.finishedAt) >= limit,
  );
}

export const columnOf = (status: OrderStatus): BoardColumn => COLUMNS[status];

/** As quatro colunas, sempre presentes. Abertas: o mais antigo primeiro. Encerrados: o mais recente. */
export function groupByColumn(orders: StaffOrder[]): Record<BoardColumn, StaffOrder[]> {
  const columns: Record<BoardColumn, StaffOrder[]> = {
    new: [],
    in_progress: [],
    ready: [],
    closed: [],
  };
  for (const order of orders) columns[columnOf(order.status)].push(order);
  const oldestFirst = (a: StaffOrder, b: StaffOrder) =>
    Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.number - b.number;
  for (const column of ['new', 'in_progress', 'ready'] as const) columns[column].sort(oldestFirst);
  const finished = (order: StaffOrder) => Date.parse(order.finishedAt ?? order.updatedAt);
  columns.closed.sort((a, b) => finished(b) - finished(a));
  return columns;
}

export interface OrderCardView {
  number: number;
  minutes: number;
  firstName: string;
  place: string;
  totalCents: number;
  payment: string;
  pixPending: boolean;
  cancelInMinutes: number | null;
}

export function cardView(order: StaffOrder, now: string): OrderCardView {
  const elapsed = Math.floor((Date.parse(now) - Date.parse(order.createdAt)) / 60_000);
  return {
    number: order.number,
    minutes: Math.max(0, elapsed),
    firstName: order.customer.name.trim().split(/\s+/)[0] ?? '',
    place: order.fulfillment === 'pickup' ? 'Retirada' : (order.neighborhoodName ?? 'Entrega'),
    totalCents: order.totalCents,
    payment: PAYMENT_LABELS[order.paymentMethod],
    pixPending: order.paymentMethod === 'pix' && order.paymentStatus === 'pending',
    cancelInMinutes:
      order.status === 'pending' && order.autoCancelAt !== null
        ? Math.max(0, Math.ceil((Date.parse(order.autoCancelAt) - Date.parse(now)) / 60_000))
        : null,
  };
}

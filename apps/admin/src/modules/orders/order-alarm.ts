// Regras do alarme do painel (spec 006, 11.1). Sem Vue, sem navegador, sem relógio do aparelho.
import type { StaffOrder } from '@foodflow/contracts';
import { formatCents } from '../pizza-catalog/money';
import { cardView } from './order-board';

/** M2: toca enquanto houver algum pedido pending. */
export function shouldRing(orders: StaffOrder[]): boolean {
  return orders.some((order) => order.status === 'pending');
}

/** Os pending que não estavam em `known`, para notificar. Ordem: number crescente. */
export function newPending(orders: StaffOrder[], known: ReadonlySet<string>): StaffOrder[] {
  return orders
    .filter((order) => order.status === 'pending' && !known.has(order.id))
    .sort((a, b) => a.number - b.number);
}

/** Texto da notificação: "Pedido #12", corpo "Maria · Retirada · R$ 54,00". */
export function notificationText(order: StaffOrder): { title: string; body: string } {
  // Os minutos não entram no texto: createdAt como "agora" evita ler o relógio do aparelho.
  const view = cardView(order, order.createdAt);
  return {
    title: `Pedido #${order.number}`,
    body: `${view.firstName} · ${view.place} · ${formatCents(view.totalCents)}`,
  };
}

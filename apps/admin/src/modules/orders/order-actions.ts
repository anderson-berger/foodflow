// Ações do detalhe do pedido (spec 006, 6.2 e 11.1). Sem Vue e sem api.
// As transições e as permissões vêm do contracts: nada é escrito de novo aqui.
import {
  nextStatuses,
  permissionFor,
  type OrderStatus,
  type Permission,
  type StaffOrder,
} from '@foodflow/contracts';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Aguardando confirmação',
  accepted: 'Aceito',
  rejected: 'Recusado',
  preparing: 'Em preparo',
  ready: 'Pronto para retirada',
  out_for_delivery: 'Saiu para entrega',
  completed: 'Concluído',
  cancelled: 'Cancelado',
};

export const ACTION_LABELS: Partial<Record<OrderStatus, string>> = {
  accepted: 'Aceitar',
  rejected: 'Recusar',
  preparing: 'Iniciar preparo',
  ready: 'Pronto para retirada',
  out_for_delivery: 'Saiu para entrega',
  completed: 'Concluir',
  cancelled: 'Cancelar pedido',
};

export const REASON_PRESETS = [
  'Fora da área',
  'Item em falta',
  'Loja fechando',
  'Cliente desistiu',
] as const;

export interface OrderAction {
  to: OrderStatus;
  label: string;
  needsReason: boolean;
}

/** Os botões do detalhe: nextStatuses filtrado pela permissão, na ordem do nextStatuses. */
export function availableActions(
  order: StaffOrder,
  can: (permission: Permission) => boolean,
): OrderAction[] {
  return nextStatuses(order)
    .filter((to) => can(permissionFor(to)))
    .map((to) => ({
      to,
      label: ACTION_LABELS[to] ?? STATUS_LABELS[to],
      needsReason: to === 'rejected' || to === 'cancelled',
    }));
}

/** "Marcar como pago" ou "Desmarcar pago"; null sem orders.manage. */
export function paymentAction(
  order: StaffOrder,
  can: (permission: Permission) => boolean,
): { paid: boolean; label: string } | null {
  if (!can('orders.manage')) return null;
  return order.paymentStatus === 'pending'
    ? { paid: true, label: 'Marcar como pago' }
    : { paid: false, label: 'Desmarcar pago' };
}

/** S7: Pix pago num pedido cancelado ou recusado precisa de devolução. */
export function refundNotice(order: StaffOrder): string | null {
  const refundable = order.status === 'cancelled' || order.status === 'rejected';
  return refundable && order.paymentMethod === 'pix' && order.paymentStatus === 'paid'
    ? 'Pix pago · devolver ao cliente'
    : null;
}

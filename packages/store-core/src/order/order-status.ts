// Textos e linha do tempo do pedido (spec 006, 10.3). Funções puras.
import { FINAL_STATUSES, type OrderStatus, type PublicOrder } from '@foodflow/contracts';

export type TimelineState = 'done' | 'current' | 'next';
export interface TimelineStep {
  status: OrderStatus;
  label: string;
  state: TimelineState;
}

const LABELS: Record<OrderStatus, string> = {
  pending: 'Aguardando o restaurante',
  accepted: 'Pedido confirmado',
  preparing: 'Em preparo',
  out_for_delivery: 'Saiu para entrega',
  ready: 'Pronto para retirada',
  completed: 'Entregue',
  rejected: 'Pedido recusado',
  cancelled: 'Pedido cancelado',
};

type Mode = PublicOrder['fulfillment'];

export const statusLabel = (status: OrderStatus, fulfillment: Mode): string =>
  status === 'completed' && fulfillment === 'pickup' ? 'Retirado' : LABELS[status];

const PAYMENT_LABELS: Record<PublicOrder['paymentMethod'], string> = {
  cash: 'Dinheiro',
  pix: 'Pix',
  credit: 'Cartão de crédito',
  debit: 'Cartão de débito',
  meal_voucher: 'Vale-refeição',
};

export const paymentLabel = (method: PublicOrder['paymentMethod']): string =>
  PAYMENT_LABELS[method];

export const isOpen = (status: OrderStatus): boolean => !FINAL_STATUSES.includes(status);

const STEPS: Record<Mode, OrderStatus[]> = {
  delivery: ['pending', 'accepted', 'preparing', 'out_for_delivery', 'completed'],
  pickup: ['pending', 'accepted', 'preparing', 'ready', 'completed'],
};

export function timeline(order: Pick<PublicOrder, 'status' | 'fulfillment' | 'acceptedAt'>) {
  const { status, fulfillment } = order;
  const step = (s: OrderStatus, state: TimelineState): TimelineStep => ({
    status: s,
    label: statusLabel(s, fulfillment),
    state,
  });
  if (status === 'rejected' || status === 'cancelled') {
    // Só o aceite deixa rastro: o que veio depois dele não se sabe.
    const done: OrderStatus[] = order.acceptedAt ? ['pending', 'accepted'] : ['pending'];
    return [...done.map((s) => step(s, 'done')), step(status, 'current')];
  }
  const current = STEPS[fulfillment].indexOf(status);
  return STEPS[fulfillment].map((s, index) =>
    step(s, index < current ? 'done' : index === current ? 'current' : 'next'),
  );
}

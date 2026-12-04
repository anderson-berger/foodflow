// Eventos do módulo (spec 006, 9.1). Nunca levam telefone, nome, endereço ou token.
import type { OutboxEvent } from '../../platform/outbox/append.js';

export interface OrderCreated extends OutboxEvent {
  type: 'order.created';
  aggregateType: 'order';
  payload: { orderId: string; unitId: string; number: number };
}

export interface OrderAutoCancelDue extends OutboxEvent {
  type: 'order.auto_cancel_due';
  aggregateType: 'order';
  payload: { orderId: string };
}

export function orderCreated(order: { id: string; unitId: string; number: number }): OrderCreated {
  return {
    type: 'order.created',
    aggregateType: 'order',
    aggregateId: order.id,
    payload: { orderId: order.id, unitId: order.unitId, number: order.number },
  };
}

export function orderAutoCancelDue(orderId: string): OrderAutoCancelDue {
  return {
    type: 'order.auto_cancel_due',
    aggregateType: 'order',
    aggregateId: orderId,
    payload: { orderId },
  };
}

export interface OrderStatusChanged extends OutboxEvent {
  type: 'order.status_changed';
  aggregateType: 'order';
  payload: { orderId: string; unitId: string; number: number; from: string; to: string };
}

export interface OrderPaymentChanged extends OutboxEvent {
  type: 'order.payment_changed';
  aggregateType: 'order';
  payload: { orderId: string; unitId: string; number: number; paid: boolean };
}

export function orderStatusChanged(
  order: { id: string; unitId: string; number: number },
  from: string,
  to: string,
): OrderStatusChanged {
  return {
    type: 'order.status_changed',
    aggregateType: 'order',
    aggregateId: order.id,
    payload: { orderId: order.id, unitId: order.unitId, number: order.number, from, to },
  };
}

export function orderPaymentChanged(
  order: { id: string; unitId: string; number: number },
  paid: boolean,
): OrderPaymentChanged {
  return {
    type: 'order.payment_changed',
    aggregateType: 'order',
    aggregateId: order.id,
    payload: { orderId: order.id, unitId: order.unitId, number: order.number, paid },
  };
}

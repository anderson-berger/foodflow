// Do banco para o PublicOrder (spec 006, 9.2). Nome, telefone e endereço do cliente não são
// lidos: o contrato não tem esses campos.
import { FINAL_STATUSES, type OrderStatus, type PublicOrder } from '@foodflow/contracts';
import type { PublicItemRow, PublicOrderRow } from './orders.repository.js';

export function toPublicOrder(order: PublicOrderRow, items: PublicItemRow[]): PublicOrder {
  const open = !FINAL_STATUSES.includes(order.status as OrderStatus);
  return {
    number: order.number,
    status: order.status as PublicOrder['status'],
    paymentStatus: order.paymentStatus as PublicOrder['paymentStatus'],
    fulfillment: order.fulfillment as PublicOrder['fulfillment'],
    neighborhoodName: order.neighborhoodName,
    items: items.map((item) => ({
      name: item.name,
      sizeName: item.sizeName,
      quantity: item.quantity,
      totalCents: item.totalCents,
    })),
    subtotalCents: order.subtotalCents,
    deliveryFeeCents: order.deliveryFeeCents,
    couponCode: order.couponCode,
    discountCents: order.discountCents,
    totalCents: order.totalCents,
    paymentMethod: order.paymentMethod as PublicOrder['paymentMethod'],
    changeForCents: order.changeForCents,
    // Só com o Pix pendente e o pedido aberto.
    pixPayload: order.paymentStatus === 'pending' && open ? order.pixPayload : null,
    minutes: { min: order.minutesMin, max: order.minutesMax },
    statusReason: order.statusReason,
    createdAt: order.createdAt.toISOString(),
    acceptedAt: order.acceptedAt?.toISOString() ?? null,
    unit: { name: order.unitName, phone: order.unitPhone },
  };
}

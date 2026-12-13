// Linhas do banco para o StaffOrder (spec 006, seção 8). Sem o corte do PublicOrder.
import type { MenuQuote, PizzaQuote, ProductQuote, StaffOrder } from '@foodflow/contracts';
import type { StaffOrderItemRow, StaffOrderRow } from './orders.staff.repository.js';

type Item = StaffOrder['items'][number];

function toItem(row: StaffOrderItemRow): Item {
  const common = {
    position: row.position,
    quantity: row.quantity,
    name: row.name,
    unitPriceCents: row.unitPriceCents,
    totalCents: row.totalCents,
    notes: row.notes,
  };
  if (row.kind === 'item') {
    return { ...common, kind: 'item', sizeName: row.sizeName, quote: row.quote as MenuQuote };
  }
  return row.kind === 'pizza'
    ? { ...common, kind: 'pizza', sizeName: row.sizeName ?? '', quote: row.quote as PizzaQuote }
    : { ...common, kind: 'product', sizeName: null, quote: row.quote as ProductQuote };
}

const iso = (date: Date | null): string | null => (date ? date.toISOString() : null);

export function toStaffOrder(
  row: StaffOrderRow,
  items: StaffOrderItemRow[],
  unit: { name: string; phone: string | null },
): StaffOrder {
  return {
    id: row.id,
    unitId: row.unitId,
    version: row.version,
    number: row.number,
    status: row.status as StaffOrder['status'],
    paymentStatus: row.paymentStatus as StaffOrder['paymentStatus'],
    fulfillment: row.fulfillment as StaffOrder['fulfillment'],
    neighborhoodName: row.neighborhoodName,
    customer: { name: row.customerName, phone: row.customerPhone },
    addressLine: row.addressLine,
    addressDetails: row.addressDetails,
    postalCode: row.postalCode,
    notes: row.notes,
    items: items.map(toItem),
    subtotalCents: row.subtotalCents,
    deliveryFeeCents: row.deliveryFeeCents,
    couponCode: row.couponCode,
    discountCents: row.discountCents,
    totalCents: row.totalCents,
    paymentMethod: row.paymentMethod as StaffOrder['paymentMethod'],
    changeForCents: row.changeForCents,
    pixPayload: row.pixPayload,
    minutes: { min: row.minutesMin, max: row.minutesMax },
    statusReason: row.statusReason,
    autoCancelAt: iso(row.autoCancelAt),
    createdAt: row.createdAt.toISOString(),
    acceptedAt: iso(row.acceptedAt),
    finishedAt: iso(row.finishedAt),
    paidAt: iso(row.paidAt),
    updatedAt: row.updatedAt.toISOString(),
    unit,
  };
}

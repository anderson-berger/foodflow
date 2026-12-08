// As linhas de total do detalhe do pedido que dependem do cupom (spec 008, seção 10).
import type { StaffOrder } from '@foodflow/contracts';
import { formatCents } from '../pizza-catalog/money';

/** "Cupom ABC10" e "− R$ 15,00"; null sem cupom. */
export function couponLine(
  order: Pick<StaffOrder, 'couponCode' | 'discountCents'>,
): { label: string; value: string } | null {
  if (order.couponCode === null || order.discountCents === 0) return null;
  return { label: `Cupom ${order.couponCode}`, value: `− ${formatCents(order.discountCents)}` };
}

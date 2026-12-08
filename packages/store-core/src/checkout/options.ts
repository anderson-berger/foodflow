// As opções e os valores do checkout, sobre a unidade da loja (spec 006, seção 10.2).
// Espelham o servidor (P5, P6, P8, P9): a tela não oferece o que ele recusa.
import type { PaymentMethod, PublicStore } from '@foodflow/contracts';

export type StoreUnit = PublicStore['units'][number];
export type FulfillmentType = 'delivery' | 'pickup';

export function deliveryAvailable(unit: StoreUnit): boolean {
  const { delivery } = unit;
  if (delivery.mode === 'off' || !delivery.minutes) return false;
  if (delivery.mode === 'fixed') return delivery.feeCents !== null;
  return delivery.neighborhoods.length > 0;
}

export function pickupAvailable(unit: StoreUnit): boolean {
  return unit.pickup.enabled && unit.pickup.minutes !== null;
}

export function fulfillmentOptions(unit: StoreUnit): FulfillmentType[] {
  const options: FulfillmentType[] = [];
  if (deliveryAvailable(unit)) options.push('delivery');
  if (pickupAvailable(unit)) options.push('pickup');
  return options;
}

// A unidade usa mealVoucher; o contrato do pedido usa meal_voucher.
const PAYMENTS = [
  ['cash', 'cash', 'Dinheiro'],
  ['pix', 'pix', 'Pix'],
  ['credit', 'credit', 'Cartão de crédito'],
  ['debit', 'debit', 'Cartão de débito'],
  ['mealVoucher', 'meal_voucher', 'Vale-refeição'],
] as const;

export function paymentOptions(unit: StoreUnit): { value: PaymentMethod; label: string }[] {
  return PAYMENTS.filter(([key]) => unit.payments[key]).map(([, value, label]) => ({
    value,
    label,
  }));
}

/** A taxa; null enquanto falta escolher o bairro. */
export function feeCents(
  unit: StoreUnit,
  fulfillment: FulfillmentType | null,
  neighborhoodId: string | null,
): number | null {
  if (fulfillment === 'pickup') return 0;
  if (fulfillment !== 'delivery') return null;
  if (unit.delivery.mode === 'fixed') return unit.delivery.feeCents;
  return unit.delivery.neighborhoods.find((n) => n.id === neighborhoodId)?.feeCents ?? null;
}

/** O prazo do modo escolhido. */
export function minutesOf(
  unit: StoreUnit,
  fulfillment: FulfillmentType | null,
): { min: number; max: number } | null {
  if (fulfillment === 'delivery') return unit.delivery.minutes;
  if (fulfillment === 'pickup') return unit.pickup.minutes;
  return null;
}

/** Total = subtotal + taxa − desconto. Sem taxa ainda, é o subtotal. */
export const totalCents = (subtotalCents: number, fee: number | null, discountCents = 0): number =>
  subtotalCents + (fee ?? 0) - discountCents;

/** Quanto falta para o mínimo; o mínimo vale para o subtotal, sem a taxa (P8). */
export const shortfallCents = (unit: StoreUnit, subtotalCents: number): number =>
  Math.max(0, unit.minOrderCents - subtotalCents);

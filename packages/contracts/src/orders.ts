// Contratos do pedido (spec 006, seção 8): checkout, acompanhamento, painel e as transições (S1, S2).
import { z } from 'zod';
import type { Permission } from './authz.js';
import { CouponCode } from './coupon-code.js';
import { MenuItemInput, MenuQuote } from './menu.js';
import { PizzaItemInput, PizzaQuote } from './pizza.js';
import { ProductItemInput, ProductQuote } from './product.js';
import { inputVersion } from './version.js';

const cents = z.number().int().min(0);
const text = (min: number, max: number) => z.string().trim().min(min).max(max);

// ── Valores ────────────────────────────────────────────────────────

export const ORDER_STATUSES = [
  'pending',
  'accepted',
  'preparing',
  'ready',
  'out_for_delivery',
  'completed',
  'rejected',
  'cancelled',
] as const;
export const OrderStatus = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof OrderStatus>;

/** Encerrado não muda mais (S1). */
export const FINAL_STATUSES: readonly OrderStatus[] = ['completed', 'rejected', 'cancelled'];

export const PaymentStatus = z.enum(['pending', 'paid']);
export type PaymentStatus = z.infer<typeof PaymentStatus>;

export const PaymentMethod = z.enum(['cash', 'pix', 'credit', 'debit', 'meal_voucher']);
export type PaymentMethod = z.infer<typeof PaymentMethod>;

export const Fulfillment = z.enum(['delivery', 'pickup']);
export type Fulfillment = z.infer<typeof Fulfillment>;

const OrderMinutes = z
  .object({ min: z.number().int().min(1).max(300), max: z.number().int().min(1).max(300) })
  .refine((m) => m.min <= m.max, { message: 'O mínimo passa do máximo', path: ['min'] });

/** 10 ou 11 dígitos depois de tirar o que não é número (P12; o check de units.phone). */
export const CustomerPhone = z
  .string()
  .transform((value) => value.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{10,11}$/));

/** 32 bytes em base64url, sem preenchimento (decisão 107). */
export const TrackingToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

// ── Checkout (P1–P14) ──────────────────────────────────────────────

export const OrderItemInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('pizza'), input: PizzaItemInput }),
  z.object({ kind: z.literal('product'), input: ProductItemInput }),
  z.object({ kind: z.literal('item'), input: MenuItemInput }),
]);
export type OrderItemInput = z.infer<typeof OrderItemInput>;

const FulfillmentInput = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('delivery'),
    neighborhoodId: z.uuid().nullable(),
    addressLine: text(5, 200),
    addressDetails: z.string().trim().max(200).optional(),
  }),
  // Estrito: endereço na retirada é 400 (P7).
  z.strictObject({ type: z.literal('pickup') }),
]);

export const PlaceOrderInput = z.object({
  idempotencyKey: z.uuid(),
  /** Gerado pela loja junto com a chave (decisão 114): a repetição devolve o mesmo token. */
  trackingToken: TrackingToken,
  unitId: z.uuid(),
  customer: z.object({ name: text(2, 80), phone: CustomerPhone }),
  fulfillment: FulfillmentInput,
  payment: z
    .object({ method: PaymentMethod, changeForCents: cents.max(10_000_000).nullable().optional() })
    .refine((p) => p.method === 'cash' || p.changeForCents == null, {
      message: 'Troco só no dinheiro',
      path: ['changeForCents'],
    }),
  notes: z.string().trim().max(280).optional(),
  items: z.array(OrderItemInput).min(1).max(30),
  expectedTotalCents: cents,
  couponCode: CouponCode.optional(),
});
export type PlaceOrderInput = z.infer<typeof PlaceOrderInput>;

export const PlaceOrderResult = z.object({
  number: z.number().int().min(1),
  trackingToken: TrackingToken,
});
export type PlaceOrderResult = z.infer<typeof PlaceOrderResult>;

// ── Acompanhamento (decisão 107) ───────────────────────────────────

export const PublicOrder = z.object({
  number: z.number().int().min(1),
  status: OrderStatus,
  paymentStatus: PaymentStatus,
  fulfillment: Fulfillment,
  neighborhoodName: z.string().nullable(),
  items: z.array(
    z.object({
      name: z.string(),
      sizeName: z.string().nullable(),
      quantity: z.number().int().min(1),
      totalCents: cents,
    }),
  ),
  subtotalCents: cents,
  deliveryFeeCents: cents,
  couponCode: z.string().nullable(),
  discountCents: cents,
  totalCents: cents,
  paymentMethod: PaymentMethod,
  changeForCents: cents.nullable(),
  pixPayload: z.string().nullable(), // só com Pix pendente e pedido aberto
  minutes: OrderMinutes,
  statusReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  acceptedAt: z.iso.datetime().nullable(),
  unit: z.object({ name: z.string(), phone: z.string().nullable() }),
});
export type PublicOrder = z.infer<typeof PublicOrder>;

// ── Painel (seção 9.3) ─────────────────────────────────────────────

const StaffOrderItem = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('pizza'),
    position: z.number().int().min(0),
    quantity: z.number().int().min(1),
    name: z.string(),
    sizeName: z.string(),
    unitPriceCents: cents,
    totalCents: cents,
    notes: z.string().nullable(),
    quote: PizzaQuote,
  }),
  z.object({
    kind: z.literal('product'),
    position: z.number().int().min(0),
    quantity: z.number().int().min(1),
    name: z.string(),
    sizeName: z.null(),
    unitPriceCents: cents,
    totalCents: cents,
    notes: z.string().nullable(),
    quote: ProductQuote,
  }),
  z.object({
    kind: z.literal('item'),
    position: z.number().int().min(0),
    quantity: z.number().int().min(1),
    name: z.string(),
    sizeName: z.string().nullable(),
    unitPriceCents: cents,
    totalCents: cents,
    notes: z.string().nullable(),
    quote: MenuQuote,
  }),
]);

export const StaffOrder = PublicOrder.omit({ items: true }).extend({
  id: z.uuid(),
  unitId: z.uuid(),
  version: z.number().int().min(1),
  customer: z.object({ name: z.string(), phone: z.string() }),
  addressLine: z.string().nullable(),
  addressDetails: z.string().nullable(),
  notes: z.string().nullable(),
  items: z.array(StaffOrderItem),
  autoCancelAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  paidAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});
export type StaffOrder = z.infer<typeof StaffOrder>;

/** cursor = now() do banco na leitura, para o próximo updatedSince (decisão 108). */
export const StaffOrderList = z.object({ orders: z.array(StaffOrder), cursor: z.iso.datetime() });
export type StaffOrderList = z.infer<typeof StaffOrderList>;

export const StaffOrderListQuery = z.object({ updatedSince: z.iso.datetime().optional() });
export type StaffOrderListQuery = z.infer<typeof StaffOrderListQuery>;

/** Motivo gravado pelo cancelamento automático (S3). */
export const AUTO_CANCEL_REASON = 'O restaurante não confirmou o pedido a tempo';

const NEEDS_REASON: readonly OrderStatus[] = ['rejected', 'cancelled'];

export const SetOrderStatusInput = z
  .object({
    version: inputVersion,
    to: OrderStatus,
    reason: text(3, 200).optional(),
    minutes: OrderMinutes.optional(),
  })
  .refine((i) => !NEEDS_REASON.includes(i.to) || i.reason !== undefined, {
    message: 'Informe o motivo',
    path: ['reason'],
  })
  .refine((i) => i.to === 'accepted' || i.minutes === undefined, {
    message: 'O prazo só vale ao aceitar',
    path: ['minutes'],
  });
export type SetOrderStatusInput = z.infer<typeof SetOrderStatusInput>;

export const SetPaymentStatusInput = z.object({ version: inputVersion, paid: z.boolean() });
export type SetPaymentStatusInput = z.infer<typeof SetPaymentStatusInput>;

// ── Transições (S1, S2) ────────────────────────────────────────────

/**
 * Para onde a equipe pode levar o pedido (S1). `pending → cancelled` fica de fora:
 * é só do cancelamento automático (S2, decisão 112).
 */
export function nextStatuses(order: {
  status: OrderStatus;
  fulfillment: Fulfillment;
}): OrderStatus[] {
  switch (order.status) {
    case 'pending':
      return ['accepted', 'rejected'];
    case 'accepted':
      return ['preparing', 'cancelled'];
    case 'preparing':
      return [order.fulfillment === 'delivery' ? 'out_for_delivery' : 'ready', 'cancelled'];
    case 'ready':
    case 'out_for_delivery':
      return ['completed', 'cancelled'];
    default:
      return [];
  }
}

/** A permissão de cada destino (S2). */
export function permissionFor(to: OrderStatus): Permission {
  return to === 'preparing' || to === 'ready' || to === 'out_for_delivery'
    ? 'orders.advance'
    : 'orders.manage';
}

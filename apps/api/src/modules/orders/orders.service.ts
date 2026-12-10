// O checkout: recalcula no servidor, confere P1 a P14 numa transação e grava o retrato
// (spec 006, 9.1). Nada de HTTP neste arquivo.
import { createHash, timingSafeEqual } from 'node:crypto';
import {
  TrackingToken,
  type ErrorCode,
  type ErrorDetail,
  type MenuQuote,
  type PizzaQuote,
  type PlaceOrderInput,
  type PlaceOrderResult,
  type ProductQuote,
  type PublicOrder,
} from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { pixPayload } from '@foodflow/pix';
import { quotePizza } from '@foodflow/pizza-pricing';
import { quoteProduct } from '@foodflow/product-pricing';
import { hashToken } from '../../platform/auth/token.js';
import { throttle } from '../../platform/auth/throttle.js';
import type { Clock } from '../../platform/clock.js';
import { tenantTimeZone } from '../../platform/db/global-repos/tenant-time-zone.js';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import { newId } from '../../platform/ids.js';
import { outbox } from '../../platform/outbox/append.js';
import { applyCoupon } from '../coupons/index.js';
import { loadPublicMenu } from '../menu/index.js';
import { loadPublicPizzaCatalog } from '../pizza-catalog/index.js';
import { loadPublicProductCatalog } from '../product-catalog/index.js';
import { orderingConditions, type OrderingConditions } from '../units/index.js';
import { orderAutoCancelDue, orderCreated } from './orders.events.js';
import { toPublicOrder } from './orders.public.mapper.js';
import { ordersRepo, type NewOrderItem } from './orders.repository.js';

/** A janela é a maior de LIMITS (1 h): o cleanupExpired não muda. */
export const ORDER_LIMITS = {
  ip: { limit: 20, windowSeconds: 60 * 60 },
  phone: { limit: 10, windowSeconds: 60 * 60 },
} as const;

/** `created: false` é a repetição (P14): a rota responde 200 em vez de 201. */
export interface PlaceOrderOutcome {
  result: PlaceOrderResult;
  created: boolean;
  /** Só no pedido novo: ids para o log. */
  logFields?: { orderId: string; unitId: string; number: number };
}

interface PlaceOrderContext {
  host: string;
  /** IP já normalizado. */
  ip: string;
  clock: Clock;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

const TOKEN_CONSTRAINT = 'orders_tracking_token_hash_key';
/** O check de order_items.name. */
const ITEM_NAME_MAX = 300;

/** O mesmo token com outra chave: o hash é único no banco. */
function isTokenReuse(error: unknown): boolean {
  const pg = error as { code?: string; constraint?: string } | null;
  return pg?.code === '23505' && pg.constraint === TOKEN_CONSTRAINT;
}

/** Corta por caractere, não por unidade UTF-16. O resumo inteiro fica no `quote`. */
const itemName = (summary: string): string => Array.from(summary).slice(0, ITEM_NAME_MAX).join('');

/** P14: a mesma chave com o mesmo token devolve o pedido; com outro token, 403. */
async function findRepeat(
  tenantId: string,
  input: PlaceOrderInput,
): Promise<PlaceOrderResult | null> {
  const found = await withTenant({ tenantId, accountId: null }, (tx) =>
    ordersRepo.findByIdempotencyKey(tx, input.idempotencyKey),
  );
  if (!found) return null;
  const expected = hashToken(input.trackingToken);
  if (
    found.trackingTokenHash.length !== expected.length ||
    !timingSafeEqual(found.trackingTokenHash, expected)
  ) {
    throw new AppError('forbidden');
  }
  return { number: found.number, trackingToken: input.trackingToken };
}

const detailsOf = (details?: Record<string, unknown>): ErrorDetail[] =>
  Object.entries(details ?? {}).map(([path, value]) => ({ path, issue: String(value) }));

interface PricedItem {
  row: NewOrderItem;
  totalCents: number;
}

/** P2: cada item pela função pura, com o cardápio lido no tx do pedido. */
async function priceItems(
  tx: TenantTx,
  orderId: string,
  items: PlaceOrderInput['items'],
): Promise<PricedItem[]> {
  const [pizzas, products] = await Promise.all([
    loadPublicPizzaCatalog(tx),
    loadPublicProductCatalog(tx),
  ]);
  // O cardápio novo só é lido se o pedido tem item novo.
  const menu = items.some((item) => item.kind === 'item') ? await loadPublicMenu(tx) : null;
  return items.map((item, index) => {
    const fail = (code: ErrorCode, details?: Record<string, unknown>): never => {
      throw new AppError(code, [{ path: `items.${index}`, issue: code }, ...detailsOf(details)]);
    };
    let quote: PizzaQuote | ProductQuote | MenuQuote;
    let sizeName: string | null = null;
    if (item.kind === 'pizza') {
      const result = quotePizza(pizzas, item.input);
      if (!result.ok) return fail(result.error, result.details);
      quote = result.quote;
      sizeName = pizzas.sizes.find((size) => size.id === item.input.sizeId)?.name ?? null;
    } else if (item.kind === 'item') {
      const result = quoteItem(menu!, item.input);
      if (!result.ok) return fail(result.error, result.details);
      quote = result.quote;
      sizeName = result.quote.label;
    } else {
      const result = quoteProduct(products, item.input);
      if (!result.ok) return fail(result.error, result.details);
      quote = result.quote;
    }
    return {
      totalCents: quote.totalCents,
      row: {
        id: newId(),
        orderId,
        position: index,
        kind: item.kind,
        quantity: item.input.quantity,
        name: itemName(quote.summary),
        sizeName,
        unitPriceCents: quote.unitPriceCents,
        totalCents: quote.totalCents,
        notes: item.input.notes ?? null,
        input: item.input,
        quote,
      },
    };
  });
}

/** P5, P6 e P7: o modo de atendimento, os minutos e a taxa. */
function fulfillmentOf(conditions: OrderingConditions, input: PlaceOrderInput) {
  const { fulfillment } = input;
  if (fulfillment.type === 'pickup') {
    const { enabled, minutes } = conditions.pickup;
    if (!enabled || !minutes) throw new AppError('fulfillment_unavailable');
    return { minutes, feeCents: 0, neighborhood: null };
  }
  const { mode, feeCents, minutes } = conditions.delivery;
  if (mode === 'off' || !minutes) throw new AppError('fulfillment_unavailable');
  // Na taxa fixa, o bairro enviado é ignorado.
  if (mode === 'fixed') return { minutes, feeCents: feeCents ?? 0, neighborhood: null };
  const neighborhood = conditions.neighborhoods.find((n) => n.id === fulfillment.neighborhoodId);
  if (!neighborhood) throw new AppError('neighborhood_not_found');
  return { minutes, feeCents: neighborhood.feeCents, neighborhood };
}

/** P9: a forma de pagamento ligada; o Pix também precisa da chave. */
function assertPayment(conditions: OrderingConditions, input: PlaceOrderInput): void {
  const { method } = input.payment;
  if (!conditions.payments[method] || (method === 'pix' && !conditions.pix)) {
    throw new AppError('payment_method_unavailable');
  }
}

/**
 * A transação do passo 5. O `store_closed` vem antes de qualquer outra conferência, e o
 * contador só sobe depois de todas elas: um pedido recusado não gasta número.
 */
async function placeInTx(
  tx: TenantTx,
  input: PlaceOrderInput,
  timeZone: string,
  clock: Clock,
): Promise<PlaceOrderOutcome> {
  const conditions = await orderingConditions(tx, input.unitId, timeZone);
  if (!conditions) throw new AppError('unit_not_found');
  if (!conditions.open) throw new AppError('store_closed');

  const { minutes, feeCents, neighborhood } = fulfillmentOf(conditions, input);
  assertPayment(conditions, input);

  const orderId = newId();
  const items = await priceItems(tx, orderId, input.items);

  const subtotalCents = items.reduce((sum, item) => sum + item.totalCents, 0);
  if (subtotalCents < conditions.minOrderCents) {
    throw new AppError('below_min_order', [
      { path: 'minOrderCents', issue: String(conditions.minOrderCents) },
    ]);
  }
  const coupon = input.couponCode
    ? await applyCoupon(tx, {
        code: input.couponCode,
        phone: input.customer.phone,
        subtotalCents,
        now: conditions.now,
        timeZone,
      })
    : null;
  const discountCents = coupon?.discountCents ?? 0;
  const totalCents = subtotalCents + feeCents - discountCents;
  if (totalCents !== input.expectedTotalCents) {
    throw new AppError('order_total_changed', [{ path: 'totalCents', issue: String(totalCents) }]);
  }
  const { changeForCents = null, method } = input.payment;
  if (changeForCents !== null && changeForCents < totalCents) {
    throw new AppError('change_too_small');
  }

  const number = await ordersRepo.nextNumber(tx, input.unitId);
  const pix =
    method === 'pix' && conditions.pix
      ? pixPayload({ ...conditions.pix, amountCents: totalCents, txid: `PED${number}` })
      : null;

  const { fulfillment } = input;
  const delivery = fulfillment.type === 'delivery' ? fulfillment : null;
  // `now` é o now() do tx: o mesmo instante do created_at.
  const autoCancelAt =
    conditions.autoCancelMinutes === null
      ? null
      : new Date(conditions.now.getTime() + conditions.autoCancelMinutes * 60_000);

  await ordersRepo.insert(tx, {
    id: orderId,
    unitId: input.unitId,
    number,
    fulfillment: fulfillment.type,
    paymentMethod: method,
    changeForCents,
    customerName: input.customer.name,
    customerPhone: input.customer.phone,
    neighborhoodId: neighborhood?.id ?? null,
    neighborhoodName: neighborhood?.name ?? null,
    addressLine: delivery?.addressLine ?? null,
    addressDetails: delivery?.addressDetails ?? null,
    notes: input.notes ?? null,
    subtotalCents,
    deliveryFeeCents: feeCents,
    couponId: coupon?.couponId ?? null,
    couponCode: coupon?.code ?? null,
    discountCents,
    totalCents,
    minutesMin: minutes.min,
    minutesMax: minutes.max,
    pixPayload: pix,
    autoCancelAt,
    trackingTokenHash: hashToken(input.trackingToken),
    idempotencyKey: input.idempotencyKey,
  });
  await ordersRepo.insertItems(
    tx,
    items.map((item) => item.row),
  );

  const created = { id: orderId, unitId: input.unitId, number };
  await outbox.append(tx, orderCreated(created), clock);
  if (autoCancelAt) {
    await outbox.append(tx, orderAutoCancelDue(orderId), clock, { notBefore: autoCancelAt });
  }
  return {
    result: { number, trackingToken: input.trackingToken },
    created: true,
    logFields: { orderId, unitId: input.unitId, number },
  };
}

export async function placeOrder(
  { host, ip, clock }: PlaceOrderContext,
  input: PlaceOrderInput,
): Promise<PlaceOrderOutcome> {
  const { tenantId } = await resolvePublicTenant(host);

  const repeat = await findRepeat(tenantId, input);
  if (repeat) return { result: repeat, created: false };

  try {
    await throttle.reserveCharges(
      [
        { key: `order_ip:${ip}`, ...ORDER_LIMITS.ip },
        // A chave nunca leva o telefone em claro.
        {
          key: `order_phone:${sha256(`${tenantId}|${input.customer.phone}`)}`,
          ...ORDER_LIMITS.phone,
        },
      ],
      clock.now(),
    );
    const timeZone = await tenantTimeZone(tenantId);
    return await withTenant({ tenantId, accountId: null }, (tx) =>
      placeInTx(tx, input, timeZone, clock),
    );
  } catch (error) {
    // P14: o primeiro envio pode ter gravado enquanto este corria. Qualquer recusa daqui
    // (limite, loja fechada, total, chave repetida) relê a chave antes de responder.
    // O número que esta chamada gastou sumiu com o rollback.
    const repeated = await findRepeat(tenantId, input);
    if (repeated) return { result: repeated, created: false };
    if (isTokenReuse(error)) throw new AppError('forbidden');
    throw error;
  }
}

/** O acompanhamento (spec 006, 9.2; decisão 116): o token vem do header, nunca do caminho. */
export async function getPublicOrder(
  host: string,
  token: string | undefined,
): Promise<PublicOrder> {
  // Sem o valor nos details: o token não pode ir para o corpo do erro.
  const parsed = TrackingToken.safeParse(token);
  if (!parsed.success) {
    throw new AppError('validation_failed', [{ path: 'x-order-token', issue: 'invalid' }]);
  }
  const { tenantId } = await resolvePublicTenant(host);
  return withTenant({ tenantId, accountId: null }, async (tx) => {
    const order = await ordersRepo.findPublicByTokenHash(tx, hashToken(parsed.data));
    if (!order) throw new AppError('not_found');
    return toPublicOrder(order, await ordersRepo.listPublicItems(tx, order.id));
  });
}

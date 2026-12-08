// As mensagens da recusa de cupom (spec 008, 4.1). Puro.
import type { ApiError } from '@foodflow/api-client';
import { ERRORS } from '@foodflow/contracts';
import { formatCents } from '../format.js';

/** "Este cupom vale para pedidos a partir de R$ 50,00". */
export const minOrderMessage = (minOrderCents: number): string =>
  `Este cupom vale para pedidos a partir de ${formatCents(minOrderCents)}`;

const PLAIN = [
  'coupon_not_found',
  'coupon_expired',
  'coupon_exhausted',
  'coupon_phone_limit',
  'coupon_first_order_only',
] as const;

/** A mensagem da recusa de cupom (4.1), ou null se o erro não é de cupom. */
export function couponMessage(error: ApiError): string | null {
  const issue = error.details?.[0]?.issue;
  switch (error.code) {
    case 'coupon_not_started': {
      const match = issue ? /^\d{4}-(\d{2})-(\d{2})$/.exec(issue) : null;
      return match
        ? `Este cupom vale a partir de ${match[2]}/${match[1]}`
        : ERRORS.coupon_not_started.message;
    }
    case 'coupon_min_order': {
      const cents = issue && /^\d+$/.test(issue) ? Number(issue) : null;
      return cents === null ? ERRORS.coupon_min_order.message : minOrderMessage(cents);
    }
    default:
      return (PLAIN as readonly string[]).includes(error.code)
        ? ERRORS[error.code as (typeof PLAIN)[number]].message
        : null;
  }
}

// As mensagens da recusa de cupom (008, loja/cupom-checkout: K1 a K3).
import { ApiError } from '@foodflow/api-client';
import { describe, expect, it } from 'vitest';
import { couponMessage } from '../src/checkout/coupon.js';
import { formatCents } from '../src/format.js';

const error = (code: ApiError['code'], issue?: string) =>
  new ApiError({
    status: 422,
    code,
    message: code,
    ...(issue ? { details: [{ path: 'coupon', issue }] } : {}),
  });

describe('couponMessage', () => {
  it('K1: coupon_not_started com a data; sem a data, a do ERRORS', () => {
    expect(couponMessage(error('coupon_not_started', '2027-01-31'))).toBe(
      'Este cupom vale a partir de 31/01',
    );
    expect(couponMessage(error('coupon_not_started'))).toBe('Este cupom ainda não começou a valer');
  });

  it('K2: coupon_min_order com o valor; coupon_expired', () => {
    expect(couponMessage(error('coupon_min_order', '5000'))).toBe(
      `Este cupom vale para pedidos a partir de ${formatCents(5000)}`,
    );
    expect(couponMessage(error('coupon_expired'))).toBe('Este cupom expirou');
  });

  it('K3: erro que não é de cupom dá null', () => {
    expect(couponMessage(error('order_total_changed'))).toBeNull();
  });
});

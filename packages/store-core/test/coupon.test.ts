// As mensagens da recusa de cupom (008, loja/cupom-checkout: K1 a K3).
import { ApiError } from '@foodflow/api-client';
import { describe, expect, it } from 'vitest';
import { couponMessage, couponOffer } from '../src/checkout/coupon.js';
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

describe('couponOffer', () => {
  const reais = (cents: number) => formatCents(cents).replace(/,00$/, '');
  const base = { endsOn: null, firstOrderOnly: false };

  it('F1: percentual sem mínimo', () => {
    expect(couponOffer({ ...base, rule: { kind: 'percent', percent: 10, minOrderCents: 0 } })).toBe(
      '10% em qualquer pedido',
    );
  });

  it('F2: valor fixo com mínimo, sem o ,00', () => {
    expect(
      couponOffer({ ...base, rule: { kind: 'fixed', amountCents: 1500, minOrderCents: 5000 } }),
    ).toBe(`${reais(1500)} em pedidos a partir de ${reais(5000)}`);
  });

  it('F3: valor fixo com centavos mantém o ,50', () => {
    const phrase = couponOffer({
      ...base,
      rule: { kind: 'fixed', amountCents: 1550, minOrderCents: 0 },
    });
    expect(phrase.startsWith(formatCents(1550))).toBe(true);
  });

  it('F4: fim e primeiro pedido', () => {
    expect(
      couponOffer({
        endsOn: '2026-12-31',
        firstOrderOnly: true,
        rule: { kind: 'percent', percent: 10, minOrderCents: 0 },
      }),
    ).toBe('10% em qualquer pedido, até 31/12, só no primeiro pedido');
  });
});

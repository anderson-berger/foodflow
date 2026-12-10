import { describe, expect, it } from 'vitest';
import {
  ERRORS,
  ROLE_PERMISSIONS,
  ROLES,
  CouponCode,
  CouponRule,
  CreateCouponInput,
  UpdateCouponInput,
  couponDiscount,
} from '../src/index.js';

const percent = (p: number, minOrderCents = 0): CouponRule => ({
  kind: 'percent',
  percent: p,
  minOrderCents,
});
const fixed = (amountCents: number, minOrderCents: number): CouponRule => ({
  kind: 'fixed',
  amountCents,
  minOrderCents,
});

const base = {
  code: 'PROMO10',
  rule: percent(10),
  startsOn: null,
  endsOn: null,
  maxUses: null,
  maxUsesPerPhone: null,
  firstOrderOnly: false,
  active: true,
  featured: false,
};

describe('couponDiscount', () => {
  it('V1: arredonda para baixo e barra abaixo do mínimo', () => {
    expect(couponDiscount(percent(10), 1999)).toEqual({ ok: true, discountCents: 199 });
    expect(couponDiscount(percent(99), 101)).toEqual({ ok: true, discountCents: 99 });
    expect(couponDiscount(fixed(1500, 4000), 3999)).toEqual({
      ok: false,
      reason: 'coupon_min_order',
    });
  });

  it('T1: subtotal igual ao mínimo vale', () => {
    expect(couponDiscount(percent(10, 5000), 5000).ok).toBe(true);
    expect(couponDiscount(fixed(1500, 4000), 4000)).toEqual({ ok: true, discountCents: 1500 });
  });

  it('T2: percent de 1 a 99 fica sempre abaixo do subtotal', () => {
    for (let p = 1; p <= 99; p++) {
      for (let s = 1; s <= 10_000; s++) {
        const r = couponDiscount(percent(p), s);
        if (!r.ok) throw new Error('não esperado');
        if (r.discountCents < 0 || r.discountCents >= s) throw new Error(`fora: ${p} ${s}`);
        if (r.discountCents !== Math.floor((s * p) / 100)) throw new Error(`conta: ${p} ${s}`);
      }
    }
  });
});

describe('CouponRule', () => {
  it('V3: recusa fixed com mínimo igual ao desconto, percent 100 e percent 0', () => {
    expect(CouponRule.safeParse(fixed(2000, 2000)).success).toBe(false);
    expect(CouponRule.safeParse(percent(100)).success).toBe(false);
    expect(CouponRule.safeParse(percent(0)).success).toBe(false);
  });

  it('aceita fixed com mínimo maior que o desconto', () => {
    expect(CouponRule.safeParse(fixed(2000, 2001)).success).toBe(true);
  });
});

describe('CouponCode', () => {
  it('T3: normaliza e valida', () => {
    expect(CouponCode.parse(' abc 10 ')).toBe('ABC10');
    expect(CouponCode.safeParse('ab').success).toBe(false);
    expect(CouponCode.safeParse('PROMO-10').success).toBe(false);
    expect(CouponCode.safeParse('ÇUPOM').success).toBe(false);
    expect(CouponCode.safeParse('A'.repeat(21)).success).toBe(false);
  });
});

describe('CreateCouponInput', () => {
  it('T4: confere a ordem das datas', () => {
    expect(
      CreateCouponInput.safeParse({ ...base, startsOn: '2026-12-10', endsOn: '2026-12-01' })
        .success,
    ).toBe(false);
    expect(CreateCouponInput.safeParse({ ...base, startsOn: '2026-12-10' }).success).toBe(true);
    expect(CreateCouponInput.safeParse(base).success).toBe(true);
  });
});

describe('UpdateCouponInput', () => {
  it('T5: parcial, mas exige version', () => {
    expect(UpdateCouponInput.safeParse({ active: false, version: 3 }).success).toBe(true);
    expect(UpdateCouponInput.safeParse({ active: false }).success).toBe(false);
  });
});

describe('erros e permissão', () => {
  it('T6: os 8 códigos com o status da tabela', () => {
    const expected = {
      coupon_not_found: 422,
      coupon_not_started: 422,
      coupon_expired: 422,
      coupon_exhausted: 422,
      coupon_phone_limit: 422,
      coupon_first_order_only: 422,
      coupon_min_order: 422,
      coupon_code_taken: 409,
    } as const;
    for (const [code, status] of Object.entries(expected)) {
      expect(ERRORS[code as keyof typeof expected].status).toBe(status);
    }
  });

  it('T7: coupons.manage só em owner, manager e support', () => {
    const withIt = ROLES.filter((r) => ROLE_PERMISSIONS[r].includes('coupons.manage'));
    expect(withIt).toEqual(['owner', 'manager', 'support']);
  });
});

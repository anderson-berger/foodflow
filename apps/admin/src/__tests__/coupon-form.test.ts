// Cupom (spec 008, seção 8): formulário ↔ contrato.
import { describe, expect, it } from 'vitest';
import {
  couponChanges,
  couponFormError,
  ruleOf,
  toCouponForm,
  toCreateCouponInput,
  type CouponFormValues,
} from '../modules/coupons/coupon-form';
import { staffCoupon } from './fixtures';

const valid = (over: Partial<CouponFormValues> = {}): CouponFormValues => ({
  ...toCouponForm(),
  code: 'ABC10',
  value: '10',
  ...over,
});

describe('coupon-form', () => {
  it('F1: valores vazios sem cupom; textos com cupom fixed', () => {
    expect(toCouponForm()).toEqual({
      code: '',
      kind: 'percent',
      value: '',
      minOrder: '',
      startsOn: '',
      endsOn: '',
      maxUses: '',
      maxUsesPerPhone: '',
      firstOrderOnly: false,
      featured: false,
    });

    const form = toCouponForm(
      staffCoupon({
        rule: { kind: 'fixed', amountCents: 1500, minOrderCents: 4000 },
        startsOn: '2026-12-01',
        endsOn: '2026-12-31',
        maxUses: 50,
        maxUsesPerPhone: 2,
      }),
    );
    expect(form).toMatchObject({
      kind: 'fixed',
      value: '15,00',
      minOrder: '40,00',
      startsOn: '2026-12-01',
      endsOn: '2026-12-31',
      maxUses: '50',
      maxUsesPerPhone: '2',
    });
  });

  it('F2: cada linha da tabela de validação', () => {
    const cases: [Partial<CouponFormValues>, string][] = [
      [{ code: 'AB' }, 'Código: de 3 a 20 letras ou números, sem acento'],
      [{ code: 'AÇAI10' }, 'Código: de 3 a 20 letras ou números, sem acento'],
      [{ value: '0' }, 'Percentual: de 1 a 99'],
      [{ value: '100' }, 'Percentual: de 1 a 99'],
      [{ value: '10,5' }, 'Percentual: de 1 a 99'],
      [{ kind: 'fixed', value: '0' }, 'Desconto: de R$ 0,01 a R$ 1.000,00'],
      [{ kind: 'fixed', value: '1000,01' }, 'Desconto: de R$ 0,01 a R$ 1.000,00'],
      [{ minOrder: 'abc' }, 'Pedido mínimo inválido'],
      [
        { kind: 'fixed', value: '15', minOrder: '10' },
        'O pedido mínimo precisa ser maior que o desconto',
      ],
      [
        { startsOn: '2026-12-31', endsOn: '2026-12-01' },
        'A data final não pode ser antes da inicial',
      ],
      [{ maxUses: '0' }, 'Limite de usos: de 1 a 100.000'],
      [{ maxUsesPerPhone: '100001' }, 'Limite de usos: de 1 a 100.000'],
      [{ maxUses: 'x' }, 'Limite de usos: de 1 a 100.000'],
    ];
    for (const [over, message] of cases) {
      expect(couponFormError(valid(over)), JSON.stringify(over)).toBe(message);
    }
    expect(couponFormError(valid())).toBeNull();
  });

  it('F3: código com espaços e minúsculas vale e vai em maiúsculas', () => {
    const values = valid({ code: ' abc10 ' });

    expect(couponFormError(values)).toBeNull();
    expect(toCreateCouponInput(values).code).toBe('ABC10');
  });

  it('F4: percent 10 sem mínimo e sem limites', () => {
    expect(toCreateCouponInput(valid())).toEqual({
      code: 'ABC10',
      rule: { kind: 'percent', percent: 10, minOrderCents: 0 },
      startsOn: null,
      endsOn: null,
      maxUses: null,
      maxUsesPerPhone: null,
      firstOrderOnly: false,
      active: true,
      featured: false,
    });
  });

  it('F5: sem mudança, só o featured, só o mínimo', () => {
    const before = staffCoupon();
    const form = toCouponForm(before);

    expect(couponChanges(before, form)).toBeNull();
    expect(couponChanges(before, { ...form, featured: true })).toEqual({ featured: true });
    expect(couponChanges(before, { ...form, minOrder: '30,00' })).toEqual({
      rule: { kind: 'percent', percent: 10, minOrderCents: 3000 },
    });
  });

  it('F6: apagar o fim manda null', () => {
    const before = staffCoupon({ endsOn: '2026-12-31' });

    expect(couponChanges(before, { ...toCouponForm(before), endsOn: '' })).toEqual({
      endsOn: null,
    });
  });

  it('F7: ruleOf é null com valor inválido e a regra com valor válido', () => {
    expect(ruleOf(valid({ value: '' }))).toBeNull();
    expect(ruleOf(valid({ kind: 'fixed', value: '15', minOrder: '40' }))).toEqual({
      kind: 'fixed',
      amountCents: 1500,
      minOrderCents: 4000,
    });
  });

  it('F8: fixed com mínimo igual ao desconto tem a mensagem da decisão 135', () => {
    expect(couponFormError(valid({ kind: 'fixed', value: '15', minOrder: '15' }))).toBe(
      'O pedido mínimo precisa ser maior que o desconto',
    );
  });
});

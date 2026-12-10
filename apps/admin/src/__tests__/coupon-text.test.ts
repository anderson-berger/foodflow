// Cupom (spec 008, seção 8): frase, validade, usos e situação.
import { COUPON_SITUATIONS } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  couponPhrase,
  couponRowText,
  discountCell,
  SITUATION_LABEL,
  usesText,
  validityText,
} from '../modules/coupons/coupon-text';

const base = { startsOn: null, endsOn: null, firstOrderOnly: false };

describe('coupon-text', () => {
  it('T1: percent com mínimo e fim', () => {
    expect(
      couponPhrase({
        ...base,
        rule: { kind: 'percent', percent: 10, minOrderCents: 5000 },
        endsOn: '2026-12-31',
      }),
    ).toBe('10% em pedidos a partir de R$ 50, até 31/12');
  });

  it('T2: fixed com mínimo, as duas datas e primeiro pedido', () => {
    expect(
      couponPhrase({
        rule: { kind: 'fixed', amountCents: 1550, minOrderCents: 4000 },
        startsOn: '2026-12-01',
        endsOn: '2026-12-31',
        firstOrderOnly: true,
      }),
    ).toBe('R$ 15,50 em pedidos a partir de R$ 40, de 01/12 até 31/12, só no primeiro pedido');
  });

  it('T3: sem mínimo e só o início', () => {
    expect(
      couponPhrase({
        ...base,
        rule: { kind: 'percent', percent: 5, minOrderCents: 0 },
        startsOn: '2027-01-10',
      }),
    ).toBe('5% em qualquer pedido, a partir de 10/01');
  });

  it('T4: validityText nos quatro casos', () => {
    expect(validityText('2026-12-01', '2026-12-31')).toBe('01/12 a 31/12');
    expect(validityText(null, '2026-12-31')).toBe('até 31/12');
    expect(validityText('2026-12-01', null)).toBe('a partir de 01/12');
    expect(validityText(null, null)).toBe('Sem prazo');
  });

  it('T5: usesText com e sem limite', () => {
    expect(usesText(3, 50)).toBe('3 de 50');
    expect(usesText(3, null)).toBe('3');
  });

  it('T6: SITUATION_LABEL cobre as cinco situações', () => {
    for (const situation of COUPON_SITUATIONS) {
      expect(SITUATION_LABEL[situation], situation).toBeTruthy();
    }
  });

  it('T-row: linha do celular com desconto, mínimo, validade e usos', () => {
    expect(
      couponRowText({
        rule: { kind: 'percent', percent: 10, minOrderCents: 5000 },
        startsOn: null,
        endsOn: '2026-12-31',
        uses: 3,
        maxUses: 20,
      }),
    ).toBe('10% · mín. R$ 50 · até 31/12 · 3 de 20 usos');
    expect(
      couponRowText({
        rule: { kind: 'fixed', amountCents: 1550, minOrderCents: 0 },
        startsOn: null,
        endsOn: null,
        uses: 1,
        maxUses: null,
      }),
    ).toBe(
      `${discountCell({ kind: 'fixed', amountCents: 1550, minOrderCents: 0 })} · Sem prazo · 1 uso`,
    );
  });
});

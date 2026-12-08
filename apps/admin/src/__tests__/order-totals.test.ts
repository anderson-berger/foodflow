// A linha do cupom no detalhe do pedido (spec 008, seção 10).
import { describe, expect, it } from 'vitest';
import { formatCents } from '../modules/pizza-catalog/money';
import { couponLine } from '../modules/orders/order-totals';

describe('couponLine', () => {
  it('D1: com cupom e desconto, mostra o código e o valor', () => {
    expect(couponLine({ couponCode: 'ABC10', discountCents: 1500 })).toEqual({
      label: 'Cupom ABC10',
      value: '− ' + formatCents(1500),
    });
  });

  it('D2: sem cupom, não mostra a linha', () => {
    expect(couponLine({ couponCode: null, discountCents: 0 })).toBeNull();
  });

  it('D3: cupom com desconto zero não mostra "− R$ 0,00"', () => {
    expect(couponLine({ couponCode: 'ABC10', discountCents: 0 })).toBeNull();
  });
});

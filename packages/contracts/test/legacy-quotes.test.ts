// O retrato dos pedidos antigos (decisão 176): só leitura, o formato de hoje não muda.
import { describe, expect, it } from 'vitest';
import { PizzaQuote, ProductQuote } from '../src/index.js';

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

describe('ProductQuote', () => {
  it('sem variantName (ausente, não null) é recusado', () => {
    const quote = {
      productId: id(1),
      productName: 'Coca-Cola',
      variantId: id(2),
      options: [],
      unitPriceCents: 600,
      totalCents: 600,
      summary: 'Coca-Cola',
    };
    expect(ProductQuote.safeParse(quote).success).toBe(false);
    expect(ProductQuote.safeParse({ ...quote, variantName: null }).success).toBe(true);
  });
});

describe('PizzaQuote', () => {
  it('aceita o retrato de uma pizza meio a meio', () => {
    const quote = {
      pricingRule: 'highest',
      baseCents: 5790,
      optionsCents: 0,
      unitPriceCents: 5790,
      totalCents: 5790,
      summary: '1/2 Calabresa · 1/2 Quatro queijos',
      fractions: [
        { position: 0, flavorId: id(1), flavorName: 'Calabresa', label: '1/2' },
        { position: 1, flavorId: id(2), flavorName: 'Quatro queijos', label: '1/2' },
      ],
      options: [],
    };
    expect(PizzaQuote.safeParse(quote).success).toBe(true);
    expect(PizzaQuote.safeParse({ ...quote, pricingRule: 'lowest' }).success).toBe(false);
  });
});

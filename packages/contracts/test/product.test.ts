// Contratos públicos do catálogo geral (spec 004, seções 8 e 9.5; tarefa 004/T02).
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  ERRORS,
  ProductItemInput,
  ProductQuote,
  type ErrorCode,
  type ProductErrorCode,
} from '../src/index.js';

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const NEW_CODES = [
  'product_not_found',
  'product_sold_out',
  'variant_not_found',
  'variant_sold_out',
  'option_sold_out',
  'flavor_sold_out',
  'category_not_found',
  'option_group_not_found',
  'product_without_variant',
  'order_mismatch',
] as const;

describe('contratos de produto', () => {
  it('C1: ProductErrorCode estende ErrorCode', () => {
    expectTypeOf<ProductErrorCode>().toExtend<ErrorCode>();
  });

  it('C2: os 10 códigos da 9.5 respondem 422', () => {
    for (const code of NEW_CODES) expect(ERRORS[code].status).toBe(422);
  });

  it('C3: ProductItemInput sem options vira []', () => {
    const parsed = ProductItemInput.parse({ productId: id(1), variantId: id(2), quantity: 1 });
    expect(parsed.options).toEqual([]);
  });

  it('C4: quantity 0 e 51 são recusadas', () => {
    const base = { productId: id(1), variantId: id(2) };
    expect(ProductItemInput.safeParse({ ...base, quantity: 0 }).success).toBe(false);
    expect(ProductItemInput.safeParse({ ...base, quantity: 51 }).success).toBe(false);
  });

  it('C5: ProductQuote sem variantName (ausente, não null) é recusado', () => {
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

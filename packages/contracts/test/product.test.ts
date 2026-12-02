// Contratos públicos do catálogo geral (spec 004, seções 8 e 9.5; tarefa 004/T02).
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  CreateProductInput,
  CreateProductOptionGroupInput,
  ERRORS,
  SetProductOptionGroupsInput,
  UpdateProductInput,
  UpdateProductOptionGroupInput,
  UpdateProductVariantInput,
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

  it('C6: UpdateProductInput só com version é recusado', () => {
    const result = UpdateProductInput.safeParse({ version: 1 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Nada para alterar');
  });

  it('C7: CreateProductInput com 11 variações é recusado', () => {
    const variants = Array.from({ length: 11 }, (_, n) => ({ name: `V${n}`, priceCents: 100 }));
    const input = { categoryId: id(1), name: 'Suco', variants };
    expect(CreateProductInput.safeParse(input).success).toBe(false);
    expect(
      CreateProductInput.safeParse({ ...input, variants: variants.slice(0, 10) }).success,
    ).toBe(true);
  });

  it('C8: CreateProductInput sem description e sem featured vira "" e false', () => {
    const parsed = CreateProductInput.parse({
      categoryId: id(1),
      name: 'Suco',
      variants: [{ name: 'Copo', priceCents: 800 }],
    });
    expect(parsed.description).toBe('');
    expect(parsed.featured).toBe(false);
  });

  it('C9: UpdateProductVariantInput com priceCents 1.000.001 é recusado', () => {
    expect(UpdateProductVariantInput.safeParse({ version: 1, priceCents: 1_000_001 }).success).toBe(
      false,
    );
    expect(UpdateProductVariantInput.safeParse({ version: 1, priceCents: 1_000_000 }).success).toBe(
      true,
    );
  });

  it('C10: UpdateProductOptionGroupInput só com minSelect é recusado', () => {
    const result = UpdateProductOptionGroupInput.safeParse({ version: 1, minSelect: 1 });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toContain(
      'Envie o mínimo e o máximo juntos',
    );
    expect(
      UpdateProductOptionGroupInput.safeParse({ version: 1, minSelect: 1, maxSelect: 2 }).success,
    ).toBe(true);
  });

  it('C11: CreateProductOptionGroupInput com mínimo 3 e máximo 2 é recusado', () => {
    expect(
      CreateProductOptionGroupInput.safeParse({ name: 'Molhos', minSelect: 3, maxSelect: 2 })
        .success,
    ).toBe(false);
    expect(
      CreateProductOptionGroupInput.safeParse({ name: 'Molhos', minSelect: 2, maxSelect: 2 })
        .success,
    ).toBe(true);
  });

  it('C12: SetProductOptionGroupsInput recusa id repetido e aceita []', () => {
    expect(SetProductOptionGroupsInput.safeParse({ groupIds: [id(1), id(1)] }).success).toBe(false);
    expect(SetProductOptionGroupsInput.safeParse({ groupIds: [] }).success).toBe(true);
  });
});

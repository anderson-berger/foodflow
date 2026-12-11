// Contratos do cardápio unificado, parte da loja (spec 013, seção 4.6).
import { describe, expect, it } from 'vitest';
import { ERRORS, FlavorColor, MENU_ERROR_CODES, MenuItemInput, MenuQuote } from '../src/index.js';

const SIZE = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150';
const PRODUCT = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1151';
const VARIANT = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1152';

const sized = { kind: 'sized', sizeId: SIZE, parts: [], quantity: 1 };
const variant = { kind: 'variant', productId: PRODUCT, variantId: VARIANT, quantity: 1 };

describe('MenuItemInput', () => {
  it('aceita as duas formas', () => {
    expect(MenuItemInput.parse(sized).kind).toBe('sized');
    expect(MenuItemInput.parse(variant).kind).toBe('variant');
  });

  it('recusa um kind desconhecido', () => {
    expect(MenuItemInput.safeParse({ ...variant, kind: 'combo' }).success).toBe(false);
  });

  it('options vazio vira []', () => {
    expect(MenuItemInput.parse(sized).options).toEqual([]);
    expect(MenuItemInput.parse(variant).options).toEqual([]);
  });

  it('parts com 5 itens é recusado', () => {
    const parts = Array.from({ length: 5 }, () => ({ position: 0, productId: PRODUCT }));
    expect(MenuItemInput.safeParse({ ...sized, parts }).success).toBe(false);
  });

  it('parts vazio passa no Zod (vira no_parts no cálculo)', () => {
    expect(MenuItemInput.safeParse(sized).success).toBe(true);
  });

  it('a posição de uma parte vai de 0 a 3', () => {
    const parts = [{ position: 4, productId: PRODUCT }];
    expect(MenuItemInput.safeParse({ ...sized, parts }).success).toBe(false);
  });
});

describe('MenuQuote', () => {
  it('aceita uma cotação variant', () => {
    expect(
      MenuQuote.safeParse({
        kind: 'variant',
        productId: PRODUCT,
        productName: 'Coca-Cola',
        sizeId: null,
        variantId: VARIANT,
        label: null,
        pricingRule: null,
        parts: [],
        options: [],
        baseCents: 600,
        optionsCents: 0,
        unitPriceCents: 600,
        totalCents: 600,
        summary: 'Coca-Cola',
      }).success,
    ).toBe(true);
  });
});

describe('MENU_ERROR_CODES', () => {
  it('todo código tem mensagem 422 em ERRORS', () => {
    for (const code of MENU_ERROR_CODES) expect(ERRORS[code].status).toBe(422);
  });
});

describe('FlavorColor', () => {
  it('aceita #rrggbb em minúsculas', () => {
    expect(FlavorColor.safeParse('#b45309').success).toBe(true);
  });

  it.each(['#B45309', 'red', '#abc'])('recusa %j', (color) => {
    expect(FlavorColor.safeParse(color).success).toBe(false);
  });
});

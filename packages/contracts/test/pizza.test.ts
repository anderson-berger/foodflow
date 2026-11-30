// Contratos do catálogo de pizza (spec 001, seção 8; tarefa 001/T02).
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  ERRORS,
  FlavorColor,
  PIZZA_ERROR_CODES,
  PizzaItemInput,
  PizzaOptionInput,
  PublicPizzaCatalog,
  type ErrorCode,
  type PizzaErrorCode,
} from '../src/index.js';

const SIZE = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150';
const FLAVOR_A = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1151';
const FLAVOR_B = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1152';
const TIER = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1153';
const ITEM = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1154';

const fractions = (count: number) =>
  Array.from({ length: count }, (_, position) => ({ position: position % 4, flavorId: FLAVOR_A }));

const item = (overrides: Record<string, unknown> = {}) => ({
  sizeId: SIZE,
  fractions: [{ position: 0, flavorId: FLAVOR_A }],
  quantity: 1,
  ...overrides,
});

describe('PizzaItemInput', () => {
  it('aceita fractions vazio (o cálculo devolve no_flavors, 5.2)', () => {
    expect(PizzaItemInput.safeParse(item({ fractions: [] })).success).toBe(true);
  });

  it('recusa 5 frações', () => {
    expect(PizzaItemInput.safeParse(item({ fractions: fractions(5) })).success).toBe(false);
  });

  it('descarta um campo extra, como um preço vindo do cliente (Q4)', () => {
    const parsed = PizzaItemInput.parse(item({ unitPriceCents: 1 }));
    expect(parsed).not.toHaveProperty('unitPriceCents');
  });

  it('options ausente vira []', () => {
    expect(PizzaItemInput.parse(item()).options).toEqual([]);
  });

  it('recusa a posição 4', () => {
    const input = item({ fractions: [{ position: 4, flavorId: FLAVOR_A }] });
    expect(PizzaItemInput.safeParse(input).success).toBe(false);
  });

  it.each([0, 51])('recusa quantity %i', (quantity) => {
    expect(PizzaItemInput.safeParse(item({ quantity })).success).toBe(false);
  });
});

describe('PizzaOptionInput', () => {
  it('sem fractions passa (pizza inteira)', () => {
    expect(PizzaOptionInput.parse({ itemId: ITEM })).toEqual({ itemId: ITEM });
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

describe('PublicPizzaCatalog', () => {
  const flavor = {
    id: FLAVOR_B,
    name: 'Calabresa',
    description: '',
    category: 'savory',
    tierId: TIER,
    color: null,
  };
  const catalog = (flavors: unknown[]) => ({
    settings: { pricingRule: 'highest', fractionOptionPricing: 'full', allowMixedCategories: true },
    sizes: [],
    tiers: [],
    flavors,
    optionGroups: [],
  });

  it('aceita sabor com color null', () => {
    expect(PublicPizzaCatalog.safeParse(catalog([flavor])).success).toBe(true);
  });

  it('recusa sabor sem o campo color', () => {
    const withoutColor: Partial<typeof flavor> = { ...flavor };
    delete withoutColor.color;
    expect(PublicPizzaCatalog.safeParse(catalog([withoutColor])).success).toBe(false);
  });
});

describe('códigos de erro', () => {
  it('todo PizzaErrorCode é um código de errors.ts', () => {
    // Não compila se um código do cálculo faltar em ERRORS.
    expectTypeOf<PizzaErrorCode>().toExtend<ErrorCode>();
  });

  it('os 15 códigos novos (6.5) respondem 422', () => {
    const adminCodes = ['prices_incomplete', 'tier_not_found', 'catalog_limit_reached'] as const;
    const codes = [...PIZZA_ERROR_CODES, ...adminCodes];
    expect(new Set(codes).size).toBe(15);
    for (const code of codes) expect(ERRORS[code].status, code).toBe(422);
  });
});

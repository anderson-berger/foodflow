// Contratos do catálogo de pizza (spec 001, seção 8; tarefa 001/T02).
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  ERRORS,
  FlavorColor,
  PIZZA_ERROR_CODES,
  PizzaItemInput,
  PizzaOptionInput,
  PublicPizzaCatalog,
  CreateOptionGroupInput,
  CreatePizzaFlavorInput,
  CreatePizzaSizeInput,
  CreatePriceTierInput,
  PizzaSettings,
  PutPizzaSettingsInput,
  ROLE_PERMISSIONS,
  UpdateOptionGroupInput,
  UpdatePizzaFlavorInput,
  UpdatePizzaSizeInput,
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
    featured: false,
    photoUrl: null,
    soldOut: false,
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

  it('os 17 códigos novos (6.5 e spec 004) respondem 422', () => {
    const adminCodes = ['prices_incomplete', 'tier_not_found', 'catalog_limit_reached'] as const;
    const codes = [...PIZZA_ERROR_CODES, ...adminCodes];
    expect(new Set(codes).size).toBe(17);
    for (const code of codes) expect(ERRORS[code].status, code).toBe(422);
  });
});

// ── Admin (001b, tarefa 001/T12) ──────────────────────────────────

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('CreatePizzaSizeInput', () => {
  const size = { name: 'Média', slices: 6, maxFlavors: 2 };

  it('preenche diameterCm e sort com os padrões', () => {
    expect(CreatePizzaSizeInput.parse(size)).toEqual({ ...size, diameterCm: null, sort: 0 });
  });

  it.each([
    ['maxFlavors 5', { maxFlavors: 5 }],
    ['slices 0', { slices: 0 }],
    ['diameterCm 9', { diameterCm: 9 }],
    ['nome só com espaços', { name: '   ' }],
  ])('recusa %s', (_, overrides) => {
    expect(ok(CreatePizzaSizeInput, { ...size, ...overrides })).toBe(false);
  });
});

describe('UpdatePizzaSizeInput', () => {
  it('recusa só o version', () => {
    const result = UpdatePizzaSizeInput.safeParse({ version: 1 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Nada para alterar');
  });

  it('aceita ativar', () => {
    expect(ok(UpdatePizzaSizeInput, { version: 1, active: true })).toBe(true);
  });
});

describe('preços', () => {
  const price = (priceCents: number, sizeId = SIZE) => ({ sizeId, priceCents });

  it('recusa o mesmo tamanho duas vezes', () => {
    const prices = [price(4990), price(5990)];
    expect(ok(CreatePriceTierInput, { name: 'Tradicional', prices })).toBe(false);
  });

  it('aceita prices vazio: a cobertura é do service', () => {
    expect(ok(CreatePriceTierInput, { name: 'Tradicional', prices: [] })).toBe(true);
  });

  it('aceita o teto do banco, 1_000_000', () => {
    const prices = [price(1_000_000)];
    expect(ok(CreatePriceTierInput, { name: 'Tradicional', prices })).toBe(true);
  });

  it.each([-1, 1.5, 1_000_001])('recusa priceCents %s', (cents) => {
    expect(ok(CreatePriceTierInput, { name: 'Tradicional', prices: [price(cents)] })).toBe(false);
  });
});

describe('sabor', () => {
  const flavor = { name: 'Calabresa', category: 'savory', tierId: TIER };

  it('preenche description e color com os padrões', () => {
    expect(CreatePizzaFlavorInput.parse(flavor)).toEqual({
      ...flavor,
      description: '',
      color: null,
      featured: false,
      sort: 0,
    });
  });

  it('recusa cor em maiúsculas', () => {
    expect(ok(CreatePizzaFlavorInput, { ...flavor, color: '#ABCDEF' })).toBe(false);
  });

  it('aceita apagar a cor', () => {
    expect(UpdatePizzaFlavorInput.parse({ version: 1, color: null })).toEqual({
      version: 1,
      color: null,
    });
  });
});

describe('grupo de opções', () => {
  it('recusa mínimo maior que o máximo', () => {
    expect(ok(CreateOptionGroupInput, { name: 'Borda', minSelect: 2, maxSelect: 1 })).toBe(false);
  });

  it('no PATCH, recusa o mínimo sem o máximo', () => {
    expect(ok(UpdateOptionGroupInput, { version: 1, minSelect: 0 })).toBe(false);
  });

  it('no PATCH, aceita o par', () => {
    expect(ok(UpdateOptionGroupInput, { version: 1, minSelect: 0, maxSelect: 3 })).toBe(true);
  });

  it('no PATCH, recusa o par invertido', () => {
    expect(ok(UpdateOptionGroupInput, { version: 1, minSelect: 3, maxSelect: 1 })).toBe(false);
  });
});

describe('configurações', () => {
  const settings = {
    version: 0,
    pricingRule: 'highest',
    fractionOptionPricing: 'full',
    allowMixedCategories: true,
  };

  it('PUT aceita version 0', () => {
    expect(ok(PutPizzaSettingsInput, settings)).toBe(true);
  });

  it.each(['pricingRule', 'fractionOptionPricing', 'allowMixedCategories'])(
    'PUT recusa sem %s',
    (field) => {
      const rest: Record<string, unknown> = { ...settings };
      delete rest[field];
      expect(ok(PutPizzaSettingsInput, rest)).toBe(false);
    },
  );

  it('PizzaSettings aceita version 0 com datas null', () => {
    expect(ok(PizzaSettings, { ...settings, createdAt: null, updatedAt: null })).toBe(true);
  });
});

describe('permissões do catálogo (6.4)', () => {
  const EXPECTED = {
    owner: { read: true, manage: true },
    manager: { read: true, manage: true },
    attendant: { read: true, manage: false },
    kitchen: { read: true, manage: false },
    courier: { read: false, manage: false },
  } as const;

  it.each(Object.entries(EXPECTED))('%s', (role, expected) => {
    const permissions = ROLE_PERMISSIONS[role as keyof typeof EXPECTED];
    expect({
      read: permissions.includes('catalog.read'),
      manage: permissions.includes('catalog.manage'),
    }).toEqual(expected);
  });
});

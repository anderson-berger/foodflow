// Contratos do catálogo de pizza (spec 001, seção 8): os públicos (001a) e os do admin (001b).
import { z } from 'zod';
import type { ErrorCode } from './errors.js';
import { Availability } from './product.js';
import { inputVersion, inputVersionOrNew } from './version.js';
import { isWellFormed } from './well-formed.js';

const cents = z.number().int().min(0);
const position = z.number().int().min(0).max(3);

export const PizzaCategory = z.enum(['savory', 'sweet']);
export type PizzaCategory = z.infer<typeof PizzaCategory>;

export const PricingRule = z.enum(['highest', 'average']);
export type PricingRule = z.infer<typeof PricingRule>;

export const FractionOptionPricing = z.enum(['full', 'proportional']);
export type FractionOptionPricing = z.infer<typeof FractionOptionPricing>;

const SizePrice = z.object({ sizeId: z.uuid(), priceCents: cents });

/** O mesmo check do banco (decisão 63): #rrggbb em minúsculas. */
export const FlavorColor = z.string().regex(/^#[0-9a-f]{6}$/);
export type FlavorColor = z.infer<typeof FlavorColor>;

// ── Entrada da loja ────────────────────────────────────────────────

export const PizzaFractionInput = z.object({ position, flavorId: z.uuid() });
export type PizzaFractionInput = z.infer<typeof PizzaFractionInput>;

export const PizzaOptionInput = z.object({
  itemId: z.uuid(),
  fractions: z.array(position).max(4).optional(), // ausente = pizza inteira
});
export type PizzaOptionInput = z.infer<typeof PizzaOptionInput>;

export const PizzaItemInput = z.object({
  sizeId: z.uuid(),
  fractions: z.array(PizzaFractionInput).max(4), // vazio passa no Zod e vira 422 no_flavors (5.2)
  options: z.array(PizzaOptionInput).max(20).default([]),
  quantity: z.number().int().min(1).max(50),
  notes: z.string().trim().max(140).refine(isWellFormed).optional(),
});
export type PizzaItemInput = z.infer<typeof PizzaItemInput>;

export const PizzaQuote = z.object({
  pricingRule: PricingRule,
  baseCents: cents,
  optionsCents: cents,
  unitPriceCents: cents,
  totalCents: cents,
  summary: z.string(), // "2/3 Calabresa · 1/3 Margherita"
  fractions: z.array(
    z.object({ position, flavorId: z.uuid(), flavorName: z.string(), label: z.string() }),
  ),
  options: z.array(
    z.object({
      itemId: z.uuid(),
      name: z.string(),
      groupId: z.uuid(),
      fractions: z.array(position).nullable(), // null = pizza inteira
      priceCents: cents, // já com a regra full/proportional aplicada
    }),
  ),
});
export type PizzaQuote = z.infer<typeof PizzaQuote>;

// ── Catálogo público ───────────────────────────────────────────────
// Listas já ordenadas por (sort, name).

export const PublicPizzaCatalog = z.object({
  settings: z.object({
    pricingRule: PricingRule,
    fractionOptionPricing: FractionOptionPricing,
    allowMixedCategories: z.boolean(),
  }),
  sizes: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      diameterCm: z.number().int().nullable(),
      slices: z.number().int(),
      maxFlavors: z.number().int(),
    }),
  ),
  tiers: z.array(z.object({ id: z.uuid(), name: z.string(), prices: z.array(SizePrice) })),
  flavors: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      description: z.string(),
      category: PizzaCategory,
      tierId: z.uuid(),
      color: FlavorColor.nullable(), // decisão 63
      featured: z.boolean(),
      photoUrl: z.string().nullable(),
      soldOut: z.boolean(),
    }),
  ),
  optionGroups: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      minSelect: z.number().int(),
      maxSelect: z.number().int(),
      allowPerFraction: z.boolean(),
      items: z.array(
        z.object({
          id: z.uuid(),
          name: z.string(),
          prices: z.array(SizePrice),
          soldOut: z.boolean(),
        }),
      ),
    }),
  ),
});
export type PublicPizzaCatalog = z.infer<typeof PublicPizzaCatalog>;

// ── Erros do cálculo ───────────────────────────────────────────────

/** Os códigos que o quotePizza pode devolver (5.2). Todos existem em ERRORS, com status 422. */
export const PIZZA_ERROR_CODES = [
  'size_not_found',
  'no_flavors',
  'too_many_flavors',
  'invalid_fraction_positions',
  'flavor_not_found',
  'flavor_sold_out',
  'mixed_categories_not_allowed',
  'price_not_configured',
  'option_not_found',
  'option_duplicated',
  'option_sold_out',
  'option_not_allowed_per_fraction',
  'option_group_min_not_met',
  'option_group_max_exceeded',
] as const satisfies readonly ErrorCode[];
export type PizzaErrorCode = (typeof PIZZA_ERROR_CODES)[number];

// ── Admin (001b) ───────────────────────────────────────────────────
// Molde de units.ts (spec 000, 10.2). Listas por (sort, name), inclusive os inativos.

const version = z.number().int().positive();
const sort = z.number().int().min(0).max(10_000);
const text = (max: number) => z.string().trim().min(1).max(max);
const timestamps = { createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() };

const hasChanges = (input: object) => Object.keys(input).length > 1;
const NOTHING_TO_CHANGE = { message: 'Nada para alterar' };

/** Na entrada, o teto do check do banco (R$ 10.000,00): acima disso seria 500, não 400. */
const SizePriceInput = z.object({ sizeId: z.uuid(), priceCents: cents.max(1_000_000) });

/** Sem sizeId repetido. Cobrir todo tamanho ativo é regra do service (6.3), não do Zod. */
const SizePrices = z
  .array(SizePriceInput)
  .max(200)
  .refine((prices) => new Set(prices.map((p) => p.sizeId)).size === prices.length, {
    message: 'Tamanho repetido',
  });

// Entidades

export const PizzaSize = z.object({
  id: z.uuid(),
  name: z.string(),
  diameterCm: z.number().int().nullable(),
  slices: z.number().int(),
  maxFlavors: z.number().int(),
  sort: z.number().int(),
  active: z.boolean(),
  version,
  ...timestamps,
});
export type PizzaSize = z.infer<typeof PizzaSize>;

/** Sem active: uma faixa não é desativada (seção 8). prices traz todos os tamanhos, ativos ou não. */
export const PriceTier = z.object({
  id: z.uuid(),
  name: z.string(),
  prices: z.array(SizePrice),
  sort: z.number().int(),
  version,
  ...timestamps,
});
export type PriceTier = z.infer<typeof PriceTier>;

export const PizzaFlavor = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  category: PizzaCategory,
  tierId: z.uuid(),
  color: FlavorColor.nullable(),
  featured: z.boolean(),
  photoUrl: z.string().nullable(),
  availability: Availability,
  sort: z.number().int(),
  active: z.boolean(),
  version,
  ...timestamps,
});
export type PizzaFlavor = z.infer<typeof PizzaFlavor>;

export const OptionGroup = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.number().int(),
  maxSelect: z.number().int(),
  allowPerFraction: z.boolean(),
  sort: z.number().int(),
  active: z.boolean(),
  version,
  ...timestamps,
});
export type OptionGroup = z.infer<typeof OptionGroup>;

export const OptionItem = z.object({
  id: z.uuid(),
  groupId: z.uuid(),
  name: z.string(),
  prices: z.array(SizePrice),
  availability: Availability,
  sort: z.number().int(),
  active: z.boolean(),
  version,
  ...timestamps,
});
export type OptionItem = z.infer<typeof OptionItem>;

/** version 0 = sem linha no banco: valem os padrões, e as datas são null (seção 4). */
export const PizzaSettings = z.object({
  pricingRule: PricingRule,
  fractionOptionPricing: FractionOptionPricing,
  allowMixedCategories: z.boolean(),
  version: z.number().int().min(0),
  createdAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});
export type PizzaSettings = z.infer<typeof PizzaSettings>;

export const StaffOptionGroup = OptionGroup.extend({ items: z.array(OptionItem) });
export type StaffOptionGroup = z.infer<typeof StaffOptionGroup>;

/** As mesmas listas do PublicPizzaCatalog, com as entidades completas e os inativos. */
export const StaffPizzaCatalog = z.object({
  settings: PizzaSettings,
  sizes: z.array(PizzaSize),
  tiers: z.array(PriceTier),
  flavors: z.array(PizzaFlavor),
  optionGroups: z.array(StaffOptionGroup),
});
export type StaffPizzaCatalog = z.infer<typeof StaffPizzaCatalog>;

// Entradas

const SizeFields = z.object({
  name: text(40),
  diameterCm: z.number().int().min(10).max(80).nullable(),
  slices: z.number().int().min(1).max(24),
  maxFlavors: z.number().int().min(1).max(4),
  sort,
});

/** Nasce inativo; não há active na criação (6.2). */
export const CreatePizzaSizeInput = SizeFields.extend({
  diameterCm: SizeFields.shape.diameterCm.default(null),
  sort: sort.default(0),
});
export type CreatePizzaSizeInput = z.infer<typeof CreatePizzaSizeInput>;

export const UpdatePizzaSizeInput = SizeFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdatePizzaSizeInput = z.infer<typeof UpdatePizzaSizeInput>;

export const CreatePriceTierInput = z.object({
  name: text(40),
  sort: sort.default(0),
  prices: SizePrices,
});
export type CreatePriceTierInput = z.infer<typeof CreatePriceTierInput>;

/** prices, quando presente, substitui todos os preços da faixa. */
export const UpdatePriceTierInput = z
  .object({
    version: inputVersion,
    name: text(40).optional(),
    sort: sort.optional(),
    prices: SizePrices.optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdatePriceTierInput = z.infer<typeof UpdatePriceTierInput>;

const FlavorFields = z.object({
  name: text(60),
  description: z.string().trim().max(300),
  category: PizzaCategory,
  tierId: z.uuid(),
  color: FlavorColor.nullable(),
  featured: z.boolean(),
  sort,
});

export const CreatePizzaFlavorInput = FlavorFields.extend({
  description: FlavorFields.shape.description.default(''),
  color: FlavorFields.shape.color.default(null),
  featured: FlavorFields.shape.featured.default(false),
  sort: sort.default(0),
});
export type CreatePizzaFlavorInput = z.infer<typeof CreatePizzaFlavorInput>;

export const UpdatePizzaFlavorInput = FlavorFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdatePizzaFlavorInput = z.infer<typeof UpdatePizzaFlavorInput>;

const GroupFields = z.object({
  name: text(40),
  minSelect: z.number().int().min(0).max(20),
  maxSelect: z.number().int().min(1).max(20),
  allowPerFraction: z.boolean(),
  sort,
});
const MIN_LE_MAX = { message: 'O mínimo passa do máximo', path: ['minSelect'] };

export const CreateOptionGroupInput = GroupFields.extend({
  allowPerFraction: GroupFields.shape.allowPerFraction.default(false),
  sort: sort.default(0),
}).refine((g) => g.minSelect <= g.maxSelect, MIN_LE_MAX);
export type CreateOptionGroupInput = z.infer<typeof CreateOptionGroupInput>;

/** minSelect e maxSelect vão juntos: assim o Zod confere o par, e o check do banco nunca dispara. */
export const UpdateOptionGroupInput = GroupFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE)
  .refine((g) => (g.minSelect === undefined) === (g.maxSelect === undefined), {
    message: 'Envie o mínimo e o máximo juntos',
    path: ['maxSelect'],
  })
  .refine(
    (g) => g.minSelect === undefined || g.maxSelect === undefined || g.minSelect <= g.maxSelect,
    MIN_LE_MAX,
  );
export type UpdateOptionGroupInput = z.infer<typeof UpdateOptionGroupInput>;

/** O groupId vem da URL. */
export const CreateOptionItemInput = z.object({
  name: text(60),
  sort: sort.default(0),
  prices: SizePrices,
});
export type CreateOptionItemInput = z.infer<typeof CreateOptionItemInput>;

/** prices, quando presente, substitui todos os preços da opção. */
export const UpdateOptionItemInput = z
  .object({
    version: inputVersion,
    name: text(60).optional(),
    sort: sort.optional(),
    active: z.boolean().optional(),
    prices: SizePrices.optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateOptionItemInput = z.infer<typeof UpdateOptionItemInput>;

/** version 0 cria a linha; senão, precisa bater com a atual (6.2). */
export const PutPizzaSettingsInput = z.object({
  version: inputVersionOrNew,
  pricingRule: PricingRule,
  fractionOptionPricing: FractionOptionPricing,
  allowMixedCategories: z.boolean(),
});
export type PutPizzaSettingsInput = z.infer<typeof PutPizzaSettingsInput>;

// Params

export const SizeIdParams = z.object({ sizeId: z.uuid() });
export const TierIdParams = z.object({ tierId: z.uuid() });
export const FlavorIdParams = z.object({ flavorId: z.uuid() });
export const GroupIdParams = z.object({ groupId: z.uuid() });
export const ItemIdParams = z.object({ itemId: z.uuid() });

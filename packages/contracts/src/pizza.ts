// Contratos públicos do catálogo de pizza (spec 001, seção 8). Os do admin entram na 001b.
import { z } from 'zod';
import type { ErrorCode } from './errors.js';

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
  notes: z.string().trim().max(140).optional(),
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
    }),
  ),
  optionGroups: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      minSelect: z.number().int(),
      maxSelect: z.number().int(),
      allowPerFraction: z.boolean(),
      items: z.array(z.object({ id: z.uuid(), name: z.string(), prices: z.array(SizePrice) })),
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
  'mixed_categories_not_allowed',
  'price_not_configured',
  'option_not_found',
  'option_duplicated',
  'option_not_allowed_per_fraction',
  'option_group_min_not_met',
  'option_group_max_exceeded',
] as const satisfies readonly ErrorCode[];
export type PizzaErrorCode = (typeof PIZZA_ERROR_CODES)[number];

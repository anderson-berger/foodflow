// Contratos do cardápio unificado, parte da loja (spec 013, seções 3.2, 4.5 e 4.6).
import { z } from 'zod';
import type { ErrorCode } from './errors.js';
import { FlavorColor, FractionOptionPricing, PricingRule } from './pizza.js';
import { isWellFormed } from './well-formed.js';

const cents = z.number().int().min(0);
const position = z.number().int().min(0).max(3);
const SizePrice = z.object({ sizeId: z.uuid(), priceCents: cents });

// ── Cardápio público ─────────────────────────────────────────────
// Só o visível, com o esgotado efetivo. Listas já ordenadas (decisão 171; produtos pela 4.3).

export const PublicSize = z.object({
  id: z.uuid(),
  name: z.string(),
  diameterCm: z.number().int().nullable(),
  slices: z.number().int().nullable(),
  maxParts: z.number().int().min(1).max(4),
});
export type PublicSize = z.infer<typeof PublicSize>;

export const PublicGrid = z.object({
  id: z.uuid(),
  name: z.string(),
  partLabel: z.string(), // "sabor"
  partLabelPlural: z.string(), // "sabores"
  pricingRule: PricingRule,
  fractionOptionPricing: FractionOptionPricing,
  allowMixedCategories: z.boolean(),
  sizes: z.array(PublicSize), // os ativos
});
export type PublicGrid = z.infer<typeof PublicGrid>;

export const PublicVariant = z.object({
  id: z.uuid(),
  name: z.string(),
  priceCents: cents,
  soldOut: z.boolean(),
});
export type PublicVariant = z.infer<typeof PublicVariant>;

export const PublicMenuProduct = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  ingredients: z.array(z.string()), // nomes, na ordem do produto
  color: FlavorColor.nullable(),
  featured: z.boolean(),
  photoUrl: z.string().nullable(),
  soldOut: z.boolean(),
  prices: z.array(SizePrice), // com grade: preço efetivo por tamanho ativo (decisão 175); sem grade: []
  variants: z.array(PublicVariant), // sem grade: as ativas, esgotadas inclusive, nunca vazia; com grade: []
  optionGroupIds: z.array(z.uuid()), // os ligados ao produto, na ordem da ligação
});
export type PublicMenuProduct = z.infer<typeof PublicMenuProduct>;

export const PublicMenuCategory = z.object({
  id: z.uuid(),
  name: z.string(),
  gridId: z.uuid().nullable(),
  optionGroupIds: z.array(z.uuid()), // os ligados à categoria
  products: z.array(PublicMenuProduct),
});
export type PublicMenuCategory = z.infer<typeof PublicMenuCategory>;

export const PublicOptionItem = z.object({
  id: z.uuid(),
  name: z.string(), // no combo, o servidor compõe "Coca-Cola 350 ml"
  priceCents: cents.nullable(), // grupo sem grade: o preço (no combo, o acréscimo); grupo de grade: null
  prices: z.array(SizePrice), // grupo de grade: por tamanho; sem grade: []
  productId: z.uuid().nullable(), // só no combo
  variantId: z.uuid().nullable(), // só no combo
  soldOut: z.boolean(), // no combo, já inclui produto ou variação esgotados
});
export type PublicOptionItem = z.infer<typeof PublicOptionItem>;

export const PublicOptionGroup = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.number().int(),
  maxSelect: z.number().int(),
  gridId: z.uuid().nullable(),
  allowPerPart: z.boolean(),
  items: z.array(PublicOptionItem),
});
export type PublicOptionGroup = z.infer<typeof PublicOptionGroup>;

export const PublicMenu = z.object({
  grids: z.array(PublicGrid),
  categories: z.array(PublicMenuCategory),
  optionGroups: z.array(PublicOptionGroup),
});
export type PublicMenu = z.infer<typeof PublicMenu>;

// ── Entrada da loja ──────────────────────────────────────────────

const quantity = z.number().int().min(1).max(50);
const notes = z.string().trim().max(140).refine(isWellFormed).optional();

export const SizedItemInput = z.object({
  kind: z.literal('sized'),
  sizeId: z.uuid(),
  parts: z.array(z.object({ position, productId: z.uuid() })).max(4), // vazio passa no Zod e vira no_parts
  options: z
    .array(z.object({ itemId: z.uuid(), parts: z.array(position).max(4).optional() }))
    .max(20)
    .default([]),
  quantity,
  notes,
});
export type SizedItemInput = z.infer<typeof SizedItemInput>;

export const VariantItemInput = z.object({
  kind: z.literal('variant'),
  productId: z.uuid(),
  variantId: z.uuid(),
  options: z
    .array(z.object({ itemId: z.uuid() }))
    .max(20)
    .default([]),
  quantity,
  notes,
});
export type VariantItemInput = z.infer<typeof VariantItemInput>;

export const MenuItemInput = z.discriminatedUnion('kind', [SizedItemInput, VariantItemInput]);
export type MenuItemInput = z.infer<typeof MenuItemInput>;

// ── Cotação ──────────────────────────────────────────────────────

export const MenuQuote = z.object({
  kind: z.enum(['sized', 'variant']),
  productId: z.uuid().nullable(), // variant: o produto; sized: null
  productName: z.string().nullable(), // variant: o nome do produto; sized: null
  sizeId: z.uuid().nullable(),
  variantId: z.uuid().nullable(),
  label: z.string().nullable(), // "Grande", "2 L"; null na variação única
  pricingRule: PricingRule.nullable(), // só sized
  parts: z.array(
    z.object({ position, productId: z.uuid(), productName: z.string(), label: z.string() }),
  ), // [] em variant
  options: z.array(
    z.object({
      itemId: z.uuid(),
      name: z.string(),
      groupId: z.uuid(),
      parts: z.array(position).nullable(), // null = item inteiro
      priceCents: cents, // já com full/proportional
    }),
  ),
  baseCents: cents,
  optionsCents: cents,
  unitPriceCents: cents,
  totalCents: cents,
  summary: z.string(),
});
export type MenuQuote = z.infer<typeof MenuQuote>;

export const MENU_ERROR_CODES = [
  'size_not_found',
  'no_parts',
  'too_many_parts',
  'invalid_part_positions',
  'product_not_found',
  'grid_mismatch',
  'product_sold_out',
  'mixed_categories_not_allowed',
  'price_not_configured',
  'variant_not_found',
  'variant_sold_out',
  'option_not_found',
  'option_duplicated',
  'option_sold_out',
  'option_not_allowed_per_part',
  'option_group_min_not_met',
  'option_group_max_exceeded',
] as const satisfies readonly ErrorCode[];
export type MenuErrorCode = (typeof MENU_ERROR_CODES)[number];

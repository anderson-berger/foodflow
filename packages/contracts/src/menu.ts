// Contratos do cardápio unificado: a loja (spec 013, seções 3.2, 4.5 e 4.6) e o admin (seção 6).
import { z } from 'zod';
import type { ErrorCode } from './errors.js';
import { inputVersion } from './version.js';
import { isWellFormed } from './well-formed.js';

const cents = z.number().int().min(0);
const position = z.number().int().min(0).max(3);
const SizePrice = z.object({ sizeId: z.uuid(), priceCents: cents });

export const PricingRule = z.enum(['highest', 'average']);
export type PricingRule = z.infer<typeof PricingRule>;

export const FractionOptionPricing = z.enum(['full', 'proportional']);
export type FractionOptionPricing = z.infer<typeof FractionOptionPricing>;

/** O mesmo check do banco (decisão 63): #rrggbb em minúsculas. */
export const FlavorColor = z.string().regex(/^#[0-9a-f]{6}$/);
export type FlavorColor = z.infer<typeof FlavorColor>;

/** Esgotado efetivo (D7). until null com soldOut = até reativar. */
export const Availability = z.object({ soldOut: z.boolean(), until: z.iso.datetime().nullable() });
export type Availability = z.infer<typeof Availability>;

export const ReorderInput = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Id repetido' }),
});
export type ReorderInput = z.infer<typeof ReorderInput>;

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

// ── Admin ────────────────────────────────────────────────────────
// Molde da seção "Admin" de product.ts. Listas por (sort, name), inativos inclusive.

const version = z.number().int().positive();
const text = (max: number) => z.string().trim().min(1).max(max);
const timestamps = { createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() };
const sort = z.number().int();

const hasChanges = (input: object) => Object.keys(input).length > 1;
const NOTHING_TO_CHANGE = { message: 'Nada para alterar' };

export const MenuSize = z.object({
  id: z.uuid(),
  gridId: z.uuid(),
  name: z.string(),
  diameterCm: z.number().int().nullable(),
  slices: z.number().int().nullable(),
  maxParts: z.number().int(),
  sort,
  active: z.boolean(),
  version,
  ...timestamps,
});
export type MenuSize = z.infer<typeof MenuSize>;

export const MenuGrid = z.object({
  id: z.uuid(),
  name: z.string(),
  partLabel: z.string(),
  partLabelPlural: z.string(),
  pricingRule: PricingRule,
  fractionOptionPricing: FractionOptionPricing,
  allowMixedCategories: z.boolean(),
  sort,
  sizes: z.array(MenuSize), // por (sort, name)
  version,
  ...timestamps,
});
export type MenuGrid = z.infer<typeof MenuGrid>;

export const MenuTier = z.object({
  id: z.uuid(),
  gridId: z.uuid(),
  name: z.string(),
  sort,
  prices: z.array(SizePrice), // todos os tamanhos da grade com preço, ativos ou não
  version,
  ...timestamps,
});
export type MenuTier = z.infer<typeof MenuTier>;

export const MenuCategory = z.object({
  id: z.uuid(),
  name: z.string(),
  gridId: z.uuid().nullable(),
  sort,
  active: z.boolean(),
  optionGroupIds: z.array(z.uuid()), // os grupos ligados, na ordem da ligação
  version,
  ...timestamps,
});
export type MenuCategory = z.infer<typeof MenuCategory>;

export const MenuIngredient = z.object({
  id: z.uuid(),
  name: z.string(),
  version,
  ...timestamps,
});
export type MenuIngredient = z.infer<typeof MenuIngredient>;

export const MenuVariant = z.object({
  id: z.uuid(),
  productId: z.uuid(),
  name: z.string(),
  priceCents: cents,
  sort,
  active: z.boolean(),
  availability: Availability,
  version,
  ...timestamps,
});
export type MenuVariant = z.infer<typeof MenuVariant>;

export const MenuProduct = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  name: z.string(),
  description: z.string(),
  color: FlavorColor.nullable(),
  featured: z.boolean(),
  active: z.boolean(),
  availability: Availability,
  photoUrl: z.string().nullable(),
  tierId: z.uuid().nullable(), // com grade: a faixa, ou null com preço próprio
  prices: z.array(SizePrice), // preço próprio por tamanho; [] com faixa ou sem grade
  variants: z.array(MenuVariant), // sem grade: todas, por (sort, name); com grade: []
  ingredientIds: z.array(z.uuid()), // na ordem do produto
  optionGroupIds: z.array(z.uuid()), // os grupos ligados ao produto, na ordem da ligação
  version,
  ...timestamps,
});
export type MenuProduct = z.infer<typeof MenuProduct>;

export const MenuOptionItem = z.object({
  id: z.uuid(),
  groupId: z.uuid(),
  name: z.string().nullable(), // null no combo
  priceCents: cents.nullable(), // sem grade: o preço (no combo, o acréscimo); com grade: null
  prices: z.array(SizePrice), // com grade: por tamanho, na ordem da grade; sem grade: []
  variantId: z.uuid().nullable(), // só no combo
  sort,
  active: z.boolean(),
  availability: Availability,
  version,
  ...timestamps,
});
export type MenuOptionItem = z.infer<typeof MenuOptionItem>;

export const MenuOptionGroup = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.number().int(),
  maxSelect: z.number().int(),
  gridId: z.uuid().nullable(),
  allowPerPart: z.boolean(),
  sort,
  active: z.boolean(),
  items: z.array(MenuOptionItem), // por (sort, name)
  version,
  ...timestamps,
});
export type MenuOptionGroup = z.infer<typeof MenuOptionGroup>;

/** Tudo do tenant, inativos inclusive. */
export const StaffMenu = z.object({
  grids: z.array(MenuGrid), // por (sort, name)
  tiers: z.array(MenuTier), // por grade (sort da grade), depois (sort, name)
  categories: z.array(MenuCategory), // por (sort, name)
  products: z.array(MenuProduct), // por categoria (sort da categoria); dentro dela, destaques e nome
  ingredients: z.array(MenuIngredient), // por nome, pt-BR
  optionGroups: z.array(MenuOptionGroup), // por (sort, name)
});
export type StaffMenu = z.infer<typeof StaffMenu>;

// Entradas

const label = text(20);
const GridFields = z.object({
  name: text(40),
  partLabel: label,
  partLabelPlural: label,
  pricingRule: PricingRule,
  fractionOptionPricing: FractionOptionPricing,
  allowMixedCategories: z.boolean(),
});

/** Só o nome é obrigatório: o resto cai no default do banco. */
export const CreateGridInput = GridFields.partial().required({ name: true });
export type CreateGridInput = z.infer<typeof CreateGridInput>;
export const UpdateGridInput = GridFields.partial()
  .extend({ version: inputVersion })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateGridInput = z.infer<typeof UpdateGridInput>;

const SizeFields = z.object({
  name: text(40),
  diameterCm: z.number().int().min(10).max(80).nullable(),
  slices: z.number().int().min(1).max(24).nullable(),
  maxParts: z.number().int().min(1).max(4),
});

/** O tamanho nasce inativo: não há active na criação. */
export const CreateSizeInput = SizeFields.extend({
  gridId: z.uuid(),
  diameterCm: SizeFields.shape.diameterCm.default(null),
  slices: SizeFields.shape.slices.default(null),
});
export type CreateSizeInput = z.infer<typeof CreateSizeInput>;
export const UpdateSizeInput = SizeFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateSizeInput = z.infer<typeof UpdateSizeInput>;

/** Na entrada, o teto do check do banco (R$ 10.000,00): acima disso seria 500, não 400. */
const SizePriceInput = z.object({ sizeId: z.uuid(), priceCents: cents.max(1_000_000) });

/** Sem sizeId repetido. Cobrir todo tamanho ativo é regra do service, não do Zod. */
const SizePrices = z
  .array(SizePriceInput)
  .max(200)
  .refine((prices) => new Set(prices.map((p) => p.sizeId)).size === prices.length, {
    message: 'Tamanho repetido',
  });

export const CreateTierInput = z.object({ gridId: z.uuid(), name: text(40), prices: SizePrices });
export type CreateTierInput = z.infer<typeof CreateTierInput>;
/** prices, quando presente, substitui todos os preços da faixa. */
export const UpdateTierInput = z
  .object({ version: inputVersion, name: text(40).optional(), prices: SizePrices.optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateTierInput = z.infer<typeof UpdateTierInput>;

export const CreateCategoryInput = z.object({ name: text(40), gridId: z.uuid().optional() });
export type CreateCategoryInput = z.infer<typeof CreateCategoryInput>;
export const UpdateCategoryInput = z
  .object({
    version: inputVersion,
    name: text(40).optional(),
    gridId: z.uuid().nullable().optional(),
    active: z.boolean().optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateCategoryInput = z.infer<typeof UpdateCategoryInput>;

export const CreateIngredientInput = z.object({ name: text(40) });
export type CreateIngredientInput = z.infer<typeof CreateIngredientInput>;
export const UpdateIngredientInput = z.object({ version: inputVersion, name: text(40) });
export type UpdateIngredientInput = z.infer<typeof UpdateIngredientInput>;

const variantPrice = cents.max(1_000_000);
const VariantFields = z.object({ name: text(40), priceCents: variantPrice });

/** De 0 a 30, sem repetir; a ordem é a do produto. */
const IngredientIds = z
  .array(z.uuid())
  .max(30)
  .refine((ids) => new Set(ids).size === ids.length, { message: 'Ingrediente repetido' });

/**
 * O preço vem em uma de três formas (tierId, prices ou variants). Qual vale depende da categoria,
 * e quem decide é o service (price_mode_invalid, 422), não o Zod (400).
 */
export const CreateMenuProductInput = z.object({
  categoryId: z.uuid(),
  name: text(60),
  description: z.string().trim().max(300).default(''),
  color: FlavorColor.nullable().default(null),
  featured: z.boolean().default(false),
  tierId: z.uuid().optional(),
  prices: SizePrices.optional(),
  variants: z.array(VariantFields).min(1).max(10).optional(), // nascem ativas, na ordem enviada
  ingredientIds: IngredientIds.default([]),
});
export type CreateMenuProductInput = z.infer<typeof CreateMenuProductInput>;

/** Trocar para preço próprio exige tierId: null e prices juntos (regra do service). */
export const UpdateMenuProductInput = z
  .object({
    version: inputVersion,
    categoryId: z.uuid().optional(),
    name: text(60).optional(),
    description: z.string().trim().max(300).optional(),
    color: FlavorColor.nullable().optional(),
    featured: z.boolean().optional(),
    active: z.boolean().optional(),
    tierId: z.uuid().nullable().optional(),
    prices: SizePrices.optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateMenuProductInput = z.infer<typeof UpdateMenuProductInput>;

export const CreateMenuVariantInput = VariantFields;
export type CreateMenuVariantInput = z.infer<typeof CreateMenuVariantInput>;
export const UpdateMenuVariantInput = VariantFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateMenuVariantInput = z.infer<typeof UpdateMenuVariantInput>;

export const SetProductIngredientsInput = z.object({ ingredientIds: IngredientIds });
export type SetProductIngredientsInput = z.infer<typeof SetProductIngredientsInput>;

export const CategoryIdParams = z.object({ categoryId: z.uuid() });
export const ProductIdParams = z.object({ productId: z.uuid() });
export const VariantIdParams = z.object({ variantId: z.uuid() });
export const SizeIdParams = z.object({ sizeId: z.uuid() });
export const TierIdParams = z.object({ tierId: z.uuid() });
export const GridIdParams = z.object({ gridId: z.uuid() });
export const IngredientIdParams = z.object({ ingredientId: z.uuid() });

// Grupos de opções, opções e ligações (spec 013, 4.5)

const GroupFields = z.object({
  name: text(40),
  minSelect: z.number().int().min(0).max(20),
  maxSelect: z.number().int().min(1).max(20),
});
const MIN_LE_MAX = { message: 'O mínimo passa do máximo', path: ['minSelect'] };

export const CreateMenuOptionGroupInput = GroupFields.extend({
  gridId: z.uuid().optional(),
  allowPerPart: z.boolean().default(false), // só com grade: regra do service
}).refine((g) => g.minSelect <= g.maxSelect, MIN_LE_MAX);
export type CreateMenuOptionGroupInput = z.infer<typeof CreateMenuOptionGroupInput>;

/** O gridId não muda. minSelect e maxSelect vão juntos: o Zod confere o par. */
export const UpdateMenuOptionGroupInput = GroupFields.partial()
  .extend({
    version: inputVersion,
    allowPerPart: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE)
  .refine((g) => (g.minSelect === undefined) === (g.maxSelect === undefined), {
    message: 'Envie o mínimo e o máximo juntos',
    path: ['maxSelect'],
  })
  .refine(
    (g) => g.minSelect === undefined || g.maxSelect === undefined || g.minSelect <= g.maxSelect,
    MIN_LE_MAX,
  );
export type UpdateMenuOptionGroupInput = z.infer<typeof UpdateMenuOptionGroupInput>;

const optionName = text(60);

/**
 * Três formas: grupo de grade (name e prices), grupo sem grade (name e priceCents) e combo
 * (variantId e priceCents). Qual vale depende do grupo, e quem decide é o service
 * (price_mode_invalid, 422), não o Zod (400).
 */
export const CreateMenuOptionItemInput = z.union([
  z.strictObject({ name: optionName, prices: SizePrices }),
  z.strictObject({ name: optionName, priceCents: variantPrice }),
  z.strictObject({ variantId: z.uuid(), priceCents: variantPrice }),
]);
export type CreateMenuOptionItemInput = z.infer<typeof CreateMenuOptionItemInput>;

/** O variantId não muda. prices, quando presente, substitui todos os preços da opção. */
export const UpdateMenuOptionItemInput = z
  .object({
    version: inputVersion,
    name: optionName.optional(),
    priceCents: variantPrice.optional(),
    prices: SizePrices.optional(),
    active: z.boolean().optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateMenuOptionItemInput = z.infer<typeof UpdateMenuOptionItemInput>;

/** Substitui a ligação inteira, já na ordem. Vazia desliga todos os grupos. */
export const SetOptionGroupLinksInput = z.object({
  groupIds: z
    .array(z.uuid())
    .max(20)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Grupo repetido' }),
});
export type SetOptionGroupLinksInput = z.infer<typeof SetOptionGroupLinksInput>;

export const OptionGroupIdParams = z.object({ groupId: z.uuid() });
export const OptionItemIdParams = z.object({ itemId: z.uuid() });

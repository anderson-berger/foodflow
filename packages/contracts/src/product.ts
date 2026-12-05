// Contratos do catálogo geral (spec 004, seção 8): a parte pública, usada pela loja e pela cotação.
// O admin entra com as tarefas da API (T04 a T06): a seção "Admin" abaixo.
import { z } from 'zod';
import type { ErrorCode } from './errors.js';
import { inputVersion } from './version.js';
import { isWellFormed } from './well-formed.js';

const cents = z.number().int().min(0);

// ── Entrada da loja ────────────────────────────────────────────────

export const ProductItemInput = z.object({
  productId: z.uuid(),
  variantId: z.uuid(),
  options: z
    .array(z.object({ itemId: z.uuid() }))
    .max(20)
    .default([]),
  quantity: z.number().int().min(1).max(50), // a loja envia 1 nesta spec (seção 16)
  notes: z.string().trim().max(140).refine(isWellFormed).optional(),
});
export type ProductItemInput = z.infer<typeof ProductItemInput>;

export const ProductQuote = z.object({
  productId: z.uuid(),
  productName: z.string(),
  variantId: z.uuid(),
  variantName: z.string().nullable(), // null quando o produto tem uma variação ativa só (7.2)
  options: z.array(
    z.object({ itemId: z.uuid(), name: z.string(), groupId: z.uuid(), priceCents: cents }),
  ),
  unitPriceCents: cents,
  totalCents: cents,
  summary: z.string(), // "Coca-Cola · 2 L", "X-Bacon + Cheddar, Ovo"
});
export type ProductQuote = z.infer<typeof ProductQuote>;

// ── Catálogo público ───────────────────────────────────────────────
// Só o que é visível (D1), com o esgotado efetivo (D7). Listas já ordenadas.

const PublicVariant = z.object({
  id: z.uuid(),
  name: z.string(),
  priceCents: cents,
  soldOut: z.boolean(),
});

const PublicProduct = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  featured: z.boolean(),
  photoUrl: z.string().nullable(),
  soldOut: z.boolean(),
  variants: z.array(PublicVariant), // as ativas, esgotadas inclusive; nunca vazia
  optionGroupIds: z.array(z.uuid()), // na ordem do produto; só grupos visíveis
});

export const PublicProductCatalog = z.object({
  categories: z.array(
    z.object({ id: z.uuid(), name: z.string(), products: z.array(PublicProduct) }),
  ),
  optionGroups: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      minSelect: z.number().int(),
      maxSelect: z.number().int(),
      items: z.array(PublicVariant), // mesma forma: id, name, priceCents, soldOut
    }),
  ),
});
export type PublicProductCatalog = z.infer<typeof PublicProductCatalog>;

// ── Erros do cálculo ───────────────────────────────────────────────

/** Os códigos que o quoteProduct pode devolver, na ordem da 7.1. Todos existem em ERRORS, com 422. */
export const PRODUCT_ERROR_CODES = [
  'product_not_found',
  'product_sold_out',
  'variant_not_found',
  'variant_sold_out',
  'option_not_found',
  'option_duplicated',
  'option_sold_out',
  'option_group_min_not_met',
  'option_group_max_exceeded',
] as const satisfies readonly ErrorCode[];
export type ProductErrorCode = (typeof PRODUCT_ERROR_CODES)[number];

// ── Admin (T04) ────────────────────────────────────────────────────
// Molde de pizza.ts. Listas por (sort, name), inativos inclusive.

const version = z.number().int().positive();
const text = (max: number) => z.string().trim().min(1).max(max);
const timestamps = { createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() };

const hasChanges = (input: object) => Object.keys(input).length > 1;
const NOTHING_TO_CHANGE = { message: 'Nada para alterar' };

/** Esgotado efetivo (D7). until null com soldOut = até reativar. */
export const Availability = z.object({ soldOut: z.boolean(), until: z.iso.datetime().nullable() });
export type Availability = z.infer<typeof Availability>;

export const ProductCategory = z.object({
  id: z.uuid(),
  name: z.string(),
  sort: z.number().int(),
  active: z.boolean(),
  version,
  ...timestamps,
});
export type ProductCategory = z.infer<typeof ProductCategory>;

export const ProductVariant = z.object({
  id: z.uuid(),
  productId: z.uuid(),
  name: z.string(),
  priceCents: cents,
  sort: z.number().int(),
  active: z.boolean(),
  availability: Availability,
  version,
  ...timestamps,
});
export type ProductVariant = z.infer<typeof ProductVariant>;

export const Product = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  name: z.string(),
  description: z.string(),
  featured: z.boolean(),
  photoUrl: z.string().nullable(),
  sort: z.number().int(),
  active: z.boolean(),
  availability: Availability,
  variants: z.array(ProductVariant), // todas, por (sort, name)
  optionGroupIds: z.array(z.uuid()), // pela ordem da ligação
  version,
  ...timestamps,
});
export type Product = z.infer<typeof Product>;

export const ProductOptionItem = z.object({
  id: z.uuid(),
  groupId: z.uuid(),
  name: z.string(),
  priceCents: cents,
  sort: z.number().int(),
  active: z.boolean(),
  availability: Availability,
  version,
  ...timestamps,
});
export type ProductOptionItem = z.infer<typeof ProductOptionItem>;

export const ProductOptionGroup = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.number().int(),
  maxSelect: z.number().int(),
  sort: z.number().int(),
  active: z.boolean(),
  items: z.array(ProductOptionItem),
  version,
  ...timestamps,
});
export type ProductOptionGroup = z.infer<typeof ProductOptionGroup>;

/** Tudo do tenant, inativos inclusive. Listas por (sort, name). */
export const StaffProductCatalog = z.object({
  categories: z.array(ProductCategory),
  products: z.array(Product), // por categoria (sort da categoria), depois (sort, name)
  optionGroups: z.array(ProductOptionGroup),
});
export type StaffProductCatalog = z.infer<typeof StaffProductCatalog>;

const priceCents = cents.max(1_000_000);
const VariantFields = z.object({ name: text(40), priceCents });

export const CreateProductCategoryInput = z.object({ name: text(40) });
export type CreateProductCategoryInput = z.infer<typeof CreateProductCategoryInput>;
export const UpdateProductCategoryInput = z
  .object({ version: inputVersion, name: text(40).optional(), active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateProductCategoryInput = z.infer<typeof UpdateProductCategoryInput>;

export const CreateProductInput = z.object({
  categoryId: z.uuid(),
  name: text(60),
  description: z.string().trim().max(300).default(''),
  featured: z.boolean().default(false),
  variants: z.array(VariantFields).min(1).max(10), // nascem ativas, na ordem enviada
});
export type CreateProductInput = z.infer<typeof CreateProductInput>;
export const UpdateProductInput = z
  .object({
    version: inputVersion,
    categoryId: z.uuid().optional(),
    name: text(60).optional(),
    description: z.string().trim().max(300).optional(),
    featured: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateProductInput = z.infer<typeof UpdateProductInput>;

export const CreateProductVariantInput = VariantFields;
export type CreateProductVariantInput = z.infer<typeof CreateProductVariantInput>;
export const UpdateProductVariantInput = VariantFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateProductVariantInput = z.infer<typeof UpdateProductVariantInput>;

export const ReorderInput = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Id repetido' }),
});
export type ReorderInput = z.infer<typeof ReorderInput>;

export const CategoryIdParams = z.object({ categoryId: z.uuid() });
export const ProductIdParams = z.object({ productId: z.uuid() });
export const VariantIdParams = z.object({ variantId: z.uuid() });

// ── Admin: grupos, opções e ligação (T05) ──────────────────────────

const GroupFields = z.object({
  name: text(40),
  minSelect: z.number().int().min(0).max(20),
  maxSelect: z.number().int().min(1).max(20),
});
const MIN_LE_MAX = { message: 'O mínimo passa do máximo', path: ['minSelect'] };

export const CreateProductOptionGroupInput = GroupFields.refine(
  (g) => g.minSelect <= g.maxSelect,
  MIN_LE_MAX,
);
export type CreateProductOptionGroupInput = z.infer<typeof CreateProductOptionGroupInput>;

/** minSelect e maxSelect vão juntos, como na pizza: o Zod confere o par. */
export const UpdateProductOptionGroupInput = GroupFields.partial()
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
export type UpdateProductOptionGroupInput = z.infer<typeof UpdateProductOptionGroupInput>;

const ItemFields = z.object({ name: text(60), priceCents });
export const CreateProductOptionItemInput = ItemFields; // o groupId vem da URL
export type CreateProductOptionItemInput = z.infer<typeof CreateProductOptionItemInput>;
export const UpdateProductOptionItemInput = ItemFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateProductOptionItemInput = z.infer<typeof UpdateProductOptionItemInput>;

/** Substitui a ligação inteira, já na ordem. Vazia desliga todos os grupos. */
export const SetProductOptionGroupsInput = z.object({
  groupIds: z
    .array(z.uuid())
    .max(10)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Grupo repetido' }),
});
export type SetProductOptionGroupsInput = z.infer<typeof SetProductOptionGroupsInput>;

export const ProductGroupIdParams = z.object({ groupId: z.uuid() });
export const ProductItemIdParams = z.object({ itemId: z.uuid() });

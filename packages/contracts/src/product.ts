// Contratos do catálogo geral (spec 004, seção 8): a parte pública, usada pela loja e pela cotação.
// Os do admin chegam com as tarefas da API (T04 a T06).
import { z } from 'zod';
import type { ErrorCode } from './errors.js';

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
  notes: z.string().trim().max(140).optional(),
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

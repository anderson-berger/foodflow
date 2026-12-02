// quoteProduct (spec 004, seção 7; decisão 87). Função pura: erro de regra é retorno, nunca exceção.
import type {
  ProductErrorCode,
  ProductItemInput,
  ProductQuote,
  PublicProductCatalog,
} from '@foodflow/contracts';

export type ProductQuoteResult =
  | { ok: true; quote: ProductQuote }
  | { ok: false; error: ProductErrorCode; details?: Record<string, unknown> };

export type CatalogProduct = PublicProductCatalog['categories'][number]['products'][number];
export type CatalogGroup = PublicProductCatalog['optionGroups'][number];

function fail(error: ProductErrorCode, details?: Record<string, unknown>): ProductQuoteResult {
  return details ? { ok: false, error, details } : { ok: false, error };
}

/** O catálogo só tem o que é visível (D1): o que não está nele não existe. */
export function findProduct(
  catalog: PublicProductCatalog,
  productId: string,
): CatalogProduct | undefined {
  for (const category of catalog.categories) {
    const product = category.products.find((candidate) => candidate.id === productId);
    if (product) return product;
  }
  return undefined;
}

/** Os grupos do produto, na ordem dele (D4). */
export function groupsOf(catalog: PublicProductCatalog, product: CatalogProduct): CatalogGroup[] {
  return product.optionGroupIds.flatMap((id) =>
    catalog.optionGroups.filter((group) => group.id === id),
  );
}

export function quoteProduct(
  catalog: PublicProductCatalog,
  input: ProductItemInput,
): ProductQuoteResult {
  // 1. O produto existe.
  const product = findProduct(catalog, input.productId);
  if (!product) return fail('product_not_found');

  // 2. O produto não está esgotado.
  if (product.soldOut) return fail('product_sold_out');

  // 3. A variação é deste produto.
  const variant = product.variants.find((candidate) => candidate.id === input.variantId);
  if (!variant) return fail('variant_not_found', { variantId: input.variantId });

  // 4. A variação não está esgotada.
  if (variant.soldOut) return fail('variant_sold_out', { variantId: variant.id });

  // 5. Toda opção está num grupo ligado a este produto.
  const groups = groupsOf(catalog, product);
  const itemsById = new Map(
    groups.flatMap((group) => group.items.map((item) => [item.id, { group, item }] as const)),
  );
  const selected: { group: CatalogGroup; item: CatalogGroup['items'][number] }[] = [];
  for (const { itemId } of input.options) {
    const found = itemsById.get(itemId);
    if (!found) return fail('option_not_found', { itemId });
    selected.push(found);
  }

  // 6. Nenhuma opção repete.
  const seen = new Set<string>();
  for (const { item } of selected) {
    if (seen.has(item.id)) return fail('option_duplicated', { itemId: item.id });
    seen.add(item.id);
  }

  // 7. Nenhuma opção está esgotada.
  for (const { item } of selected) {
    if (item.soldOut) return fail('option_sold_out', { itemId: item.id });
  }

  // 8 e 9. Grupo a grupo, na ordem do produto: primeiro o mínimo, depois o máximo (como na 001).
  for (const group of groups) {
    const count = selected.filter((option) => option.group.id === group.id).length;
    if (count < group.minSelect) return fail('option_group_min_not_met', { groupId: group.id });
    if (count > group.maxSelect) return fail('option_group_max_exceeded', { groupId: group.id });
  }

  // As opções saem na ordem dos grupos e, dentro de cada um, na do grupo (7.2).
  const options: ProductQuote['options'] = groups.flatMap((group) =>
    group.items
      .filter((item) => seen.has(item.id))
      .map((item) => ({
        itemId: item.id,
        name: item.name,
        groupId: group.id,
        priceCents: item.priceCents,
      })),
  );
  const unitPriceCents =
    variant.priceCents + options.reduce((sum, option) => sum + option.priceCents, 0);
  const variantName = product.variants.length === 1 ? null : variant.name;
  const head = variantName ? `${product.name} · ${variantName}` : product.name;
  const summary =
    options.length > 0 ? `${head} + ${options.map((option) => option.name).join(', ')}` : head;

  return {
    ok: true,
    quote: {
      productId: product.id,
      productName: product.name,
      variantId: variant.id,
      variantName,
      options,
      unitPriceCents,
      totalCents: unitPriceCents * input.quantity,
      summary,
    },
  };
}

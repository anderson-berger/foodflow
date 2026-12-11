// quoteItem (spec 013, seção 4.6). Função pura: erro de regra é retorno, nunca exceção.
import type {
  MenuErrorCode,
  MenuItemInput,
  MenuQuote,
  PublicMenu,
  SizedItemInput,
  VariantItemInput,
} from '@foodflow/contracts';
import { fractionLabel, summary } from './labels.js';
import { divHalfUp } from './math.js';

export type MenuQuoteResult =
  | { ok: true; quote: MenuQuote }
  | { ok: false; error: MenuErrorCode; details?: Record<string, unknown> };

type Category = PublicMenu['categories'][number];
type Product = Category['products'][number];
type Group = PublicMenu['optionGroups'][number];
type OptionItem = Group['items'][number];
type Selected = { group: Group; item: OptionItem };

function fail(error: MenuErrorCode, details?: Record<string, unknown>): MenuQuoteResult {
  return details ? { ok: false, error, details } : { ok: false, error };
}

function priceAt(prices: { sizeId: string; priceCents: number }[], sizeId: string) {
  return prices.find((price) => price.sizeId === sizeId)?.priceCents;
}

function findProduct(menu: PublicMenu, productId: string) {
  for (const category of menu.categories) {
    const product = category.products.find((candidate) => candidate.id === productId);
    if (product) return { category, product };
  }
  return undefined;
}

/** Os grupos de uma lista de produtos: categoria e depois produto, sem repetir (4.5). */
export function groupsOfItem(
  menu: PublicMenu,
  owners: readonly { category: Category; product: Product }[],
) {
  const ids = new Set<string>();
  for (const { category, product } of owners) {
    for (const id of [...category.optionGroupIds, ...product.optionGroupIds]) ids.add(id);
  }
  // Um groupId que não está no cardápio é ignorado.
  return [...ids].flatMap((id) => menu.optionGroups.filter((group) => group.id === id));
}

function itemsById(groups: readonly Group[]) {
  return new Map<string, Selected>(
    groups.flatMap((group) => group.items.map((item) => [item.id, { group, item }] as const)),
  );
}

export function quoteItem(menu: PublicMenu, input: MenuItemInput): MenuQuoteResult {
  return input.kind === 'sized' ? quoteSized(menu, input) : quoteVariant(menu, input);
}

function quoteSized(menu: PublicMenu, input: SizedItemInput): MenuQuoteResult {
  // 1. O tamanho existe em alguma grade; essa é a grade do item.
  let grid: PublicMenu['grids'][number] | undefined;
  let size: PublicMenu['grids'][number]['sizes'][number] | undefined;
  for (const candidate of menu.grids) {
    const found = candidate.sizes.find((s) => s.id === input.sizeId);
    if (found) {
      grid = candidate;
      size = found;
      break;
    }
  }
  if (!grid || !size) return fail('size_not_found');
  const { pricingRule, fractionOptionPricing, allowMixedCategories } = grid;

  // 2. Pelo menos 1 parte.
  const k = input.parts.length;
  if (k === 0) return fail('no_parts');

  // 3. k cabe no tamanho.
  if (k > size.maxParts) return fail('too_many_parts', { maxParts: size.maxParts });

  // 4. As posições são exatamente 0..k−1, sem repetir.
  const ordered = [...input.parts].sort((a, b) => a.position - b.position);
  if (ordered.some((part, index) => part.position !== index)) {
    return fail('invalid_part_positions');
  }

  // 5. Todo produto existe em alguma categoria.
  const chosen: { position: number; category: Category; product: Product }[] = [];
  for (const { position, productId } of ordered) {
    const found = findProduct(menu, productId);
    if (!found) return fail('product_not_found', { productId });
    chosen.push({ position, ...found });
  }

  // 5a. A categoria de toda parte tem a grade do item.
  for (const { category, product } of chosen) {
    if (category.gridId !== grid.id) return fail('grid_mismatch', { productId: product.id });
  }

  // 5b. Nenhuma parte está esgotada.
  for (const { product } of chosen) {
    if (product.soldOut) return fail('product_sold_out', { productId: product.id });
  }

  // 6. Sem mistura de categorias, quando a grade proíbe.
  if (!allowMixedCategories && new Set(chosen.map((c) => c.category.id)).size > 1) {
    return fail('mixed_categories_not_allowed');
  }

  // 7. Toda parte tem preço no tamanho.
  const partPrices: number[] = [];
  for (const { product } of chosen) {
    const price = priceAt(product.prices, size.id);
    if (price === undefined) return fail('price_not_configured', { productId: product.id });
    partPrices.push(price);
  }

  // 8. Toda opção está num grupo do item (4.5).
  const groups = groupsOfItem(menu, chosen);
  const byId = itemsById(groups);
  const selected: (Selected & { parts: number[] | undefined })[] = [];
  for (const { itemId, parts } of input.options) {
    const found = byId.get(itemId);
    if (!found) return fail('option_not_found', { itemId });
    selected.push({ ...found, parts });
  }

  // 9. Nenhum itemId repete.
  const seen = new Set<string>();
  for (const { item } of selected) {
    if (seen.has(item.id)) return fail('option_duplicated', { itemId: item.id });
    seen.add(item.id);
  }

  // 9b. Nenhuma opção está esgotada.
  for (const { item } of selected) {
    if (item.soldOut) return fail('option_sold_out', { itemId: item.id });
  }

  // 10. As partes de uma opção, quando presentes, não são vazias, não repetem e são < k.
  for (const { item, parts } of selected) {
    if (!parts) continue;
    const invalid =
      parts.length === 0 || new Set(parts).size !== parts.length || parts.some((p) => p >= k);
    if (invalid) return fail('invalid_part_positions', { itemId: item.id });
  }

  // 11. Opção por parte só em grupo que permite.
  for (const { group, item, parts } of selected) {
    if (parts && !group.allowPerPart)
      return fail('option_not_allowed_per_part', { itemId: item.id });
  }

  // 12. Toda opção tem preço: de grade, no tamanho; sem grade, o priceCents.
  const options: MenuQuote['options'] = [];
  for (const { group, item, parts } of selected) {
    const price = group.gridId ? priceAt(item.prices, size.id) : (item.priceCents ?? undefined);
    if (price === undefined) return fail('price_not_configured', { itemId: item.id });
    const proportional = parts !== undefined && fractionOptionPricing === 'proportional';
    options.push({
      itemId: item.id,
      name: item.name,
      groupId: group.id,
      parts: parts ? [...parts] : null,
      priceCents: proportional ? divHalfUp(price * parts.length, k) : price,
    });
  }

  // 13. Opções distintas por grupo do item. Um grupo sem opções não existe.
  for (const group of groups) {
    if (group.items.length === 0) continue;
    const count = selected.filter((option) => option.group.id === group.id).length;
    if (count < group.minSelect) return fail('option_group_min_not_met', { groupId: group.id });
    if (count > group.maxSelect) return fail('option_group_max_exceeded', { groupId: group.id });
  }

  // As opções saem na ordem dos grupos do item e, dentro de cada um, na do grupo (como na variação),
  // qualquer que seja a ordem em que chegaram. O preço de cada uma não depende dela.
  const rank = new Map(
    groups.flatMap((group) => group.items).map((item, index) => [item.id, index] as const),
  );
  options.sort((a, b) => rank.get(a.itemId)! - rank.get(b.itemId)!);

  const baseCents =
    pricingRule === 'highest'
      ? Math.max(...partPrices)
      : divHalfUp(
          partPrices.reduce((sum, price) => sum + price, 0),
          k,
        );
  const optionsCents = options.reduce((sum, option) => sum + option.priceCents, 0);
  const unitPriceCents = baseCents + optionsCents;

  return {
    ok: true,
    quote: {
      kind: 'sized',
      productId: null,
      productName: null,
      sizeId: size.id,
      variantId: null,
      label: size.name,
      pricingRule,
      baseCents,
      optionsCents,
      unitPriceCents,
      totalCents: unitPriceCents * input.quantity,
      summary: summary(
        chosen.map((c) => ({ productId: c.product.id, productName: c.product.name })),
      ),
      parts: chosen.map(({ position, product }) => ({
        position,
        productId: product.id,
        productName: product.name,
        label: fractionLabel(k),
      })),
      options,
    },
  };
}

function quoteVariant(menu: PublicMenu, input: VariantItemInput): MenuQuoteResult {
  // 1. O produto existe.
  const found = findProduct(menu, input.productId);
  if (!found) return fail('product_not_found');
  const { product } = found;

  // 2. O produto não está esgotado.
  if (product.soldOut) return fail('product_sold_out');

  // 3. A variação é dele (produto de grade não tem variações).
  const variant = product.variants.find((candidate) => candidate.id === input.variantId);
  if (!variant) return fail('variant_not_found', { variantId: input.variantId });

  // 4. A variação não está esgotada.
  if (variant.soldOut) return fail('variant_sold_out', { variantId: variant.id });

  // 5. Toda opção está num grupo do item (4.5).
  const groups = groupsOfItem(menu, [found]);
  const byId = itemsById(groups);
  const selected: Selected[] = [];
  for (const { itemId } of input.options) {
    const option = byId.get(itemId);
    if (!option) return fail('option_not_found', { itemId });
    selected.push(option);
  }

  // 6. Nenhuma opção repete.
  const seen = new Set<string>();
  for (const { item } of selected) {
    if (seen.has(item.id)) return fail('option_duplicated', { itemId: item.id });
    seen.add(item.id);
  }

  // 7. Nenhuma opção está esgotada (no combo, o soldOut já vem pronto do servidor).
  for (const { item } of selected) {
    if (item.soldOut) return fail('option_sold_out', { itemId: item.id });
  }

  // 8. Toda opção tem priceCents.
  for (const { item } of selected) {
    if (item.priceCents === null) return fail('price_not_configured', { itemId: item.id });
  }

  // 9. Grupo a grupo, na ordem do item: primeiro o mínimo, depois o máximo.
  for (const group of groups) {
    const count = selected.filter((option) => option.group.id === group.id).length;
    if (count < group.minSelect) return fail('option_group_min_not_met', { groupId: group.id });
    if (count > group.maxSelect) return fail('option_group_max_exceeded', { groupId: group.id });
  }

  // As opções saem na ordem dos grupos e, dentro de cada um, na do grupo.
  const options: MenuQuote['options'] = groups.flatMap((group) =>
    group.items
      .filter((item) => seen.has(item.id))
      .map((item) => ({
        itemId: item.id,
        name: item.name,
        groupId: group.id,
        parts: null,
        priceCents: item.priceCents ?? 0,
      })),
  );
  const optionsCents = options.reduce((sum, option) => sum + option.priceCents, 0);
  const unitPriceCents = variant.priceCents + optionsCents;
  const label = product.variants.length === 1 ? null : variant.name;
  const head = label ? `${product.name} · ${label}` : product.name;
  const text =
    options.length > 0 ? `${head} + ${options.map((option) => option.name).join(', ')}` : head;

  return {
    ok: true,
    quote: {
      kind: 'variant',
      productId: product.id,
      productName: product.name,
      sizeId: null,
      variantId: variant.id,
      label,
      pricingRule: null,
      baseCents: variant.priceCents,
      optionsCents,
      unitPriceCents,
      totalCents: unitPriceCents * input.quantity,
      summary: text,
      parts: [],
      options,
    },
  };
}

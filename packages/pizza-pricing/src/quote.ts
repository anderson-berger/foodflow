// quotePizza (spec 001, seções 5.1 e 5.2). Função pura: erro de regra é retorno, nunca exceção.
import type {
  PizzaErrorCode,
  PizzaItemInput,
  PizzaQuote,
  PublicPizzaCatalog,
} from '@foodflow/contracts';
import { fractionLabel, summary } from './labels.js';
import { divHalfUp } from './math.js';

export type QuoteResult =
  | { ok: true; quote: PizzaQuote }
  | { ok: false; error: PizzaErrorCode; details?: Record<string, unknown> };

type Group = PublicPizzaCatalog['optionGroups'][number];

function fail(error: PizzaErrorCode, details?: Record<string, unknown>): QuoteResult {
  return details ? { ok: false, error, details } : { ok: false, error };
}

function priceAt(prices: { sizeId: string; priceCents: number }[], sizeId: string) {
  return prices.find((price) => price.sizeId === sizeId)?.priceCents;
}

/** O catálogo recebido só tem itens ativos: o que não está nele não existe. */
export function quotePizza(catalog: PublicPizzaCatalog, input: PizzaItemInput): QuoteResult {
  const { pricingRule, fractionOptionPricing, allowMixedCategories } = catalog.settings;

  // 1. O tamanho existe.
  const size = catalog.sizes.find((candidate) => candidate.id === input.sizeId);
  if (!size) return fail('size_not_found');

  // 2. Pelo menos 1 fração.
  const k = input.fractions.length;
  if (k === 0) return fail('no_flavors');

  // 3. k cabe no tamanho.
  if (k > size.maxFlavors) return fail('too_many_flavors', { maxFlavors: size.maxFlavors });

  // 4. As posições são exatamente 0..k−1, sem repetir.
  const ordered = [...input.fractions].sort((a, b) => a.position - b.position);
  if (ordered.some((fraction, index) => fraction.position !== index)) {
    return fail('invalid_fraction_positions');
  }

  // 5. Todo sabor existe.
  const chosen: { position: number; flavor: PublicPizzaCatalog['flavors'][number] }[] = [];
  for (const { position, flavorId } of ordered) {
    const flavor = catalog.flavors.find((candidate) => candidate.id === flavorId);
    if (!flavor) return fail('flavor_not_found', { flavorId });
    chosen.push({ position, flavor });
  }

  // 5b. Nenhum sabor está esgotado (spec 004, D9).
  for (const { flavor } of chosen) {
    if (flavor.soldOut) return fail('flavor_sold_out', { flavorId: flavor.id });
  }

  // 6. Sem mistura de categorias, quando a configuração proíbe.
  if (!allowMixedCategories && new Set(chosen.map((c) => c.flavor.category)).size > 1) {
    return fail('mixed_categories_not_allowed');
  }

  // 7. Toda faixa usada tem preço no tamanho.
  const flavorPrices: number[] = [];
  for (const { flavor } of chosen) {
    const tier = catalog.tiers.find((candidate) => candidate.id === flavor.tierId);
    // O servidor nunca monta um catálogo assim: é bug, não erro de regra.
    if (!tier) throw new Error(`catalog without tier ${flavor.tierId}`);
    const price = priceAt(tier.prices, size.id);
    if (price === undefined) return fail('price_not_configured', { tierId: tier.id });
    flavorPrices.push(price);
  }

  // 8. Toda opção existe (um item de grupo inativo não vem no catálogo).
  const itemsById = new Map<string, { group: Group; item: Group['items'][number] }>(
    catalog.optionGroups.flatMap((group) =>
      group.items.map((item) => [item.id, { group, item }] as const),
    ),
  );
  const selected: {
    group: Group;
    item: Group['items'][number];
    fractions: number[] | undefined;
  }[] = [];
  for (const { itemId, fractions } of input.options) {
    const found = itemsById.get(itemId);
    if (!found) return fail('option_not_found', { itemId });
    selected.push({ ...found, fractions });
  }

  // 9. Nenhum itemId repete.
  const seen = new Set<string>();
  for (const { item } of selected) {
    if (seen.has(item.id)) return fail('option_duplicated', { itemId: item.id });
    seen.add(item.id);
  }

  // 9b. Nenhuma opção está esgotada (spec 004, D9).
  for (const { item } of selected) {
    if (item.soldOut) return fail('option_sold_out', { itemId: item.id });
  }

  // 10. As frações de uma opção, quando presentes, não são vazias, não repetem e são < k.
  for (const { item, fractions } of selected) {
    if (!fractions) continue;
    const invalid =
      fractions.length === 0 ||
      new Set(fractions).size !== fractions.length ||
      fractions.some((position) => position >= k);
    if (invalid) return fail('invalid_fraction_positions', { itemId: item.id });
  }

  // 11. Opção por fração só em grupo que permite.
  for (const { group, item, fractions } of selected) {
    if (fractions && !group.allowPerFraction) {
      return fail('option_not_allowed_per_fraction', { itemId: item.id });
    }
  }

  // 12. Toda opção tem preço no tamanho.
  const options: PizzaQuote['options'] = [];
  for (const { group, item, fractions } of selected) {
    const price = priceAt(item.prices, size.id);
    if (price === undefined) return fail('price_not_configured', { itemId: item.id });
    const proportional = fractions !== undefined && fractionOptionPricing === 'proportional';
    options.push({
      itemId: item.id,
      name: item.name,
      groupId: group.id,
      fractions: fractions ? [...fractions] : null,
      priceCents: proportional ? divHalfUp(price * fractions.length, k) : price,
    });
  }

  // 13. Quantidade de opções distintas por grupo. Um grupo sem opções no catálogo não existe.
  for (const group of catalog.optionGroups) {
    if (group.items.length === 0) continue;
    const count = selected.filter((option) => option.group.id === group.id).length;
    if (count < group.minSelect) return fail('option_group_min_not_met', { groupId: group.id });
    if (count > group.maxSelect) return fail('option_group_max_exceeded', { groupId: group.id });
  }

  const baseCents =
    pricingRule === 'highest'
      ? Math.max(...flavorPrices)
      : divHalfUp(
          flavorPrices.reduce((sum, price) => sum + price, 0),
          k,
        );
  const optionsCents = options.reduce((sum, option) => sum + option.priceCents, 0);
  const unitPriceCents = baseCents + optionsCents;

  return {
    ok: true,
    quote: {
      pricingRule,
      baseCents,
      optionsCents,
      unitPriceCents,
      totalCents: unitPriceCents * input.quantity,
      summary: summary(chosen.map((c) => ({ flavorId: c.flavor.id, flavorName: c.flavor.name }))),
      fractions: chosen.map(({ position, flavor }) => ({
        position,
        flavorId: flavor.id,
        flavorName: flavor.name,
        label: fractionLabel(k),
      })),
      options,
    },
  };
}

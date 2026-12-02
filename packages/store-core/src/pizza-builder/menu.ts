// O que a página da loja deriva do cardápio (spec 001, 001c, item 1).
import type { PublicPizzaCatalog } from '@foodflow/contracts';

type Flavor = PublicPizzaCatalog['flavors'][number];

/** O menor preço da faixa do sabor entre os tamanhos do catálogo (que só tem ativos). */
export function fromPriceCents(catalog: PublicPizzaCatalog, flavor: Flavor): number | null {
  const sizeIds = new Set(catalog.sizes.map((size) => size.id));
  const tier = catalog.tiers.find((t) => t.id === flavor.tierId);
  const prices = (tier?.prices ?? [])
    .filter((price) => sizeIds.has(price.sizeId))
    .map((price) => price.priceCents);
  return prices.length > 0 ? Math.min(...prices) : null;
}

/**
 * O selo da faixa. Em cada categoria, a primeira faixa na ordem do catálogo, entre as
 * usadas pelos sabores dela, não tem selo.
 */
export function tierBadge(catalog: PublicPizzaCatalog, flavor: Flavor): string | null {
  const used = new Set(
    catalog.flavors.filter((f) => f.category === flavor.category).map((f) => f.tierId),
  );
  if (catalog.tiers.find((tier) => used.has(tier.id))?.id === flavor.tierId) return null;
  const tier = catalog.tiers.find((t) => t.id === flavor.tierId);
  return tier ? tier.name.toLocaleUpperCase('pt-BR') : null;
}

export const maxFlavorsOf = (catalog: PublicPizzaCatalog): number =>
  Math.max(0, ...catalog.sizes.map((size) => size.maxFlavors));

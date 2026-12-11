// O que a loja deriva do cardápio novo (spec 013, seções 4.3, 4.5 e 9).
import type { PublicGrid, PublicMenu } from '@foodflow/contracts';
import { compareProducts, groupsOfItem } from '@foodflow/menu-pricing';

export type MenuCategory = PublicMenu['categories'][number];
export type MenuProduct = MenuCategory['products'][number];
export type MenuGroup = PublicMenu['optionGroups'][number];

export interface ProductRef {
  category: MenuCategory;
  product: MenuProduct;
  /** A grade da categoria; nulo quando a categoria não tem grade. */
  grid: PublicGrid | null;
}

export function productOf(menu: PublicMenu, productId: string): ProductRef | undefined {
  for (const category of menu.categories) {
    const product = category.products.find((candidate) => candidate.id === productId);
    if (product) {
      const grid = menu.grids.find((candidate) => candidate.id === category.gridId) ?? null;
      return { category, product, grid };
    }
  }
  return undefined;
}

/** Algum tamanho da grade aceita mais de uma parte. */
export const isDivisible = (grid: PublicGrid | null | undefined): boolean =>
  grid?.sizes.some((size) => size.maxParts > 1) ?? false;

/** O menor preço entre os tamanhos ou as variações não esgotadas; nulo se não houver. */
export function fromPriceCents(product: MenuProduct): number | null {
  const prices = [
    ...product.prices.map((price) => price.priceCents),
    ...product.variants.filter((variant) => !variant.soldOut).map((variant) => variant.priceCents),
  ];
  return prices.length > 0 ? Math.min(...prices) : null;
}

/** Os destaques de todas as categorias: na ordem das categorias e, dentro, a do compareProducts. */
export function featuredProducts(menu: PublicMenu): MenuProduct[] {
  return menu.categories.flatMap((category) =>
    category.products.filter((product) => product.featured).sort(compareProducts),
  );
}

/** Os grupos de opções do item, na ordem do quoteItem (4.5): é a mesma função do menu-pricing. */
export { groupsOfItem };

/** Dá para pedir agora: o produto existe, não está esgotado, tem variação disponível e cada grupo se atende. */
export function isOrderable(menu: PublicMenu, productId: string): boolean {
  const found = productOf(menu, productId);
  if (!found || found.product.soldOut) return false;
  const { product } = found;
  // Produto de grade não tem variação: ele é pedido pelo tamanho.
  if (!found.grid && !product.variants.some((variant) => !variant.soldOut)) return false;
  return groupsOfItem(menu, [found]).every(
    (group) => group.items.filter((item) => !item.soldOut).length >= group.minSelect,
  );
}

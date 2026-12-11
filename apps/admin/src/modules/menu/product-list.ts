// Lista de produtos do cardápio novo (spec 013, 4.3 e seção 8): ordem, busca e preço em texto.
// Moldes: modules/product-catalog/product-list.ts e modules/pizza-catalog/flavor-list.ts, sem importar.
import type { MenuCategory, MenuProduct, StaffMenu } from '@foodflow/contracts';
import { formatReais } from './money';

const collator = new Intl.Collator('pt-BR');

/** Os destaques primeiro e, dentro de cada grupo, pelo nome (pt-BR). Não altera a lista de entrada. */
export const sortProducts = (products: readonly MenuProduct[]): MenuProduct[] =>
  [...products].sort(
    (a, b) => Number(b.featured) - Number(a.featured) || collator.compare(a.name, b.name),
  );

/** Minúsculas e sem acento, para a busca. */
export const normalizeSearch = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim();

const money = (cents: number): string => `R$ ${formatReais(cents)}`;

/** "R$ 45,00", "R$ 39,00 a R$ 59,00" ou "Sem preço". */
export function rangeText(prices: readonly number[]): string {
  if (prices.length === 0) return 'Sem preço';
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high ? money(low) : `${money(low)} a ${money(high)}`;
}

/** Os preços do produto: da faixa ou próprios por tamanho ativo (com grade), ou das variações ativas. */
export function productPrices(product: MenuProduct, category: MenuCategory, menu: StaffMenu) {
  if (category.gridId === null) {
    return product.variants
      .filter((variant) => variant.active)
      .map((variant) => variant.priceCents);
  }
  const activeSizes = new Set(
    (menu.grids.find((grid) => grid.id === category.gridId)?.sizes ?? [])
      .filter((size) => size.active)
      .map((size) => size.id),
  );
  const prices = product.tierId
    ? (menu.tiers.find((tier) => tier.id === product.tierId)?.prices ?? [])
    : product.prices;
  return prices.filter((price) => activeSizes.has(price.sizeId)).map((price) => price.priceCents);
}

export const productPriceText = (
  product: MenuProduct,
  category: MenuCategory,
  menu: StaffMenu,
): string => rangeText(productPrices(product, category, menu));

export interface ProductSection {
  category: MenuCategory;
  products: MenuProduct[];
}

/**
 * Um cartão por categoria, na ordem dela. Com busca, ficam só as categorias com resultado.
 * `categories` já vem por (sort, name) da API.
 */
export function productSections(menu: StaffMenu, query: string): ProductSection[] {
  const needle = normalizeSearch(query);
  return menu.categories
    .map((category) => ({
      category,
      products: sortProducts(
        menu.products.filter(
          (product) =>
            product.categoryId === category.id &&
            (needle === '' || normalizeSearch(product.name).includes(needle)),
        ),
      ),
    }))
    .filter((section) => needle === '' || section.products.length > 0);
}

/** Cardápio vazio (seção 2, passo 1): nenhuma categoria e nenhuma grade. */
export const isMenuEmpty = (menu: StaffMenu): boolean =>
  menu.categories.length === 0 && menu.grids.length === 0;

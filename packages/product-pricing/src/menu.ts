// Ajudas de leitura do catálogo de produtos (spec 004, D6). A loja e a API usam as mesmas.
import type { PublicProductCatalog } from '@foodflow/contracts';
import { findProduct, groupsOf, type CatalogProduct } from './quote.js';

/** D6: dá para pedir agora. Um produto fora do catálogo não é pedível. */
export function isOrderable(catalog: PublicProductCatalog, productId: string): boolean {
  const product = findProduct(catalog, productId);
  if (!product || product.soldOut) return false;
  if (!product.variants.some((variant) => !variant.soldOut)) return false;
  return groupsOf(catalog, product).every(
    (group) => group.items.filter((item) => !item.soldOut).length >= group.minSelect,
  );
}

/** O menor preço entre as variações disponíveis; null se todas esgotaram. */
export function fromPriceCents(product: CatalogProduct): number | null {
  const prices = product.variants
    .filter((variant) => !variant.soldOut)
    .map((variant) => variant.priceCents);
  return prices.length > 0 ? Math.min(...prices) : null;
}

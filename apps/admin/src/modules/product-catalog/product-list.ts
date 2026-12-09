// Lista de produtos: grupos por categoria, estado e faixa de preço. Sem Vue.
import type { Product, ProductCategory, StaffProductCatalog } from '@foodflow/contracts';
import { formatCents } from '../pizza-catalog/money';

export interface ProductStatus {
  tone: 'success' | 'attention' | 'neutral';
  label: string;
}

export interface ProductGroup {
  category: ProductCategory;
  products: Product[];
}

/** Desativado vale mais que esgotado: o produto desativado nem aparece na loja. */
export function productStatus(product: Product): ProductStatus {
  if (!product.active) return { tone: 'neutral', label: 'Desativado' };
  if (product.availability.soldOut) return { tone: 'attention', label: 'Esgotado hoje' };
  return { tone: 'success', label: 'À venda' };
}

/** "R$ 8,00", ou "R$ 8,00 a R$ 14,00" com preços diferentes. Só as variações ativas, se houver. */
export function priceRange(product: Product): string {
  const active = product.variants.filter((variant) => variant.active);
  const list = active.length > 0 ? active : product.variants;
  if (list.length === 0) return '';
  const prices = list.map((variant) => variant.priceCents);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high ? formatCents(low) : `${formatCents(low)} a ${formatCents(high)}`;
}

/** Um grupo por categoria, na ordem das categorias; produto de categoria desconhecida fica de fora. */
export function productGroups({ categories, products }: StaffProductCatalog): ProductGroup[] {
  return categories.map((category) => ({
    category,
    products: products.filter((product) => product.categoryId === category.id),
  }));
}

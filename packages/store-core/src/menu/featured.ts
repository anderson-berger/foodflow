// Os destaques da página inicial (spec 004, D12): primeiro os sabores, depois os produtos,
// cada um na ordem do cardápio. Esgotado continua na lista; a tela mostra o selo.
import type { PublicPizzaCatalog, PublicProductCatalog } from '@foodflow/contracts';
import type { CatalogProduct } from '@foodflow/product-pricing';

export type FeaturedItem =
  | { kind: 'flavor'; flavor: PublicPizzaCatalog['flavors'][number] }
  | { kind: 'product'; product: CatalogProduct };

export function featuredItems(
  pizza: PublicPizzaCatalog | null,
  products: PublicProductCatalog | null,
): FeaturedItem[] {
  const flavors = (pizza?.flavors ?? [])
    .filter((flavor) => flavor.featured)
    .map((flavor): FeaturedItem => ({ kind: 'flavor', flavor }));
  const featuredProducts = (products?.categories ?? [])
    .flatMap((category) => category.products)
    .filter((product) => product.featured)
    .map((product): FeaturedItem => ({ kind: 'product', product }));
  return [...flavors, ...featuredProducts];
}

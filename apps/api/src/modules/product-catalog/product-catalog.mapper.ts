// Linhas do banco para o contrato público (spec 004, 8). Aplica a D1: o que não é visível
// não sai. O esgotado de cada linha já vem calculado (D7).
import type {
  Availability,
  Product,
  ProductCategory,
  ProductOptionGroup,
  ProductOptionItem,
  ProductVariant,
  PublicProductCatalog,
  StaffProductCatalog,
} from '@foodflow/contracts';
import { imageUrl } from '../../platform/images/index.js';
import type {
  CategoryRow,
  FullProductCatalogRows,
  OptionGroupRow,
  OptionItemRow,
  ProductsWithChildren,
  VariantRow,
  VisibleCatalogRows,
} from './product-catalog.repository.js';

/** O banco guarda a chave; a URL sai de imageUrl. */
const toPhotoUrl = (key: string | null): string | null => (key === null ? null : imageUrl(key));

/** Agrupa por uma chave, mantendo a ordem em que as linhas chegaram. */
function groupBy<T>(list: T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of list) {
    const bucket = groups.get(key(row));
    if (bucket) bucket.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}

export function toPublicProductCatalog(rows: VisibleCatalogRows): PublicProductCatalog {
  // 1. Grupos com as opções deles. Grupo sem opção fica de fora.
  const itemsByGroup = groupBy(rows.optionItems, (item) => item.groupId);
  const groups = rows.optionGroups.flatMap((group) => {
    const items = itemsByGroup.get(group.id);
    if (!items) return [];
    return [
      {
        id: group.id,
        name: group.name,
        minSelect: group.minSelect,
        maxSelect: group.maxSelect,
        items: items.map((item) => ({
          id: item.id,
          name: item.name,
          priceCents: item.priceCents,
          soldOut: item.soldOutNow,
        })),
      },
    ];
  });
  const visibleGroupIds = new Set(groups.map((group) => group.id));

  // 2. Produtos com as variações. Produto sem variação fica de fora.
  const variantsByProduct = groupBy(rows.variants, (variant) => variant.productId);
  const linksByProduct = groupBy(rows.links, (link) => link.productId);
  const products = rows.products.flatMap((product) => {
    const variants = variantsByProduct.get(product.id);
    if (!variants) return [];
    return [
      {
        categoryId: product.categoryId,
        product: {
          id: product.id,
          name: product.name,
          description: product.description,
          featured: product.featured,
          photoUrl: toPhotoUrl(product.photoKey),
          // Só o dele: "todas as variações esgotadas" quem junta é o isOrderable (D6).
          soldOut: product.soldOutNow,
          variants: variants.map((variant) => ({
            id: variant.id,
            name: variant.name,
            priceCents: variant.priceCents,
            soldOut: variant.soldOutNow,
          })),
          optionGroupIds: (linksByProduct.get(product.id) ?? [])
            .map((link) => link.groupId)
            .filter((groupId) => visibleGroupIds.has(groupId)),
        },
      },
    ];
  });

  // 3. Categorias com os produtos. Categoria sem produto fica de fora.
  const productsByCategory = groupBy(products, (entry) => entry.categoryId);
  const categories = rows.categories.flatMap((category) => {
    const entries = productsByCategory.get(category.id);
    if (!entries) return [];
    return [{ id: category.id, name: category.name, products: entries.map((e) => e.product) }];
  });

  // 4. Só os grupos ligados a algum produto que sobrou.
  const linked = new Set(
    categories.flatMap((category) => category.products.flatMap((p) => p.optionGroupIds)),
  );
  return { categories, optionGroups: groups.filter((group) => linked.has(group.id)) };
}

// ── Admin (T04) ────────────────────────────────────────────────────

const toStamps = (row: { version: number; createdAt: Date; updatedAt: Date }) => ({
  version: row.version,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** `until` só vale enquanto o esgotado é efetivo (D7). */
const toAvailability = (row: { soldOutNow: boolean; soldOutUntil: Date | null }): Availability => ({
  soldOut: row.soldOutNow,
  until: row.soldOutNow && row.soldOutUntil ? row.soldOutUntil.toISOString() : null,
});

export const toProductCategory = (row: CategoryRow): ProductCategory => ({
  id: row.id,
  name: row.name,
  sort: row.sort,
  active: row.active,
  ...toStamps(row),
});

export const toProductVariant = (row: VariantRow): ProductVariant => ({
  id: row.id,
  productId: row.productId,
  name: row.name,
  priceCents: row.priceCents,
  sort: row.sort,
  active: row.active,
  availability: toAvailability(row),
  ...toStamps(row),
});

export const toProductOptionItem = (row: OptionItemRow): ProductOptionItem => ({
  id: row.id,
  groupId: row.groupId,
  name: row.name,
  priceCents: row.priceCents,
  sort: row.sort,
  active: row.active,
  availability: toAvailability(row),
  ...toStamps(row),
});

/** Produtos na ordem recebida, cada um com as variações e as ligações dele. */
export function toProducts({ products, variants, links }: ProductsWithChildren): Product[] {
  const variantsByProduct = groupBy(variants, (variant) => variant.productId);
  const linksByProduct = groupBy(links, (link) => link.productId);
  return products.map((product) => ({
    id: product.id,
    categoryId: product.categoryId,
    name: product.name,
    description: product.description,
    featured: product.featured,
    photoUrl: toPhotoUrl(product.photoKey),
    sort: product.sort,
    active: product.active,
    availability: toAvailability(product),
    variants: (variantsByProduct.get(product.id) ?? []).map(toProductVariant),
    optionGroupIds: (linksByProduct.get(product.id) ?? []).map((link) => link.groupId),
    ...toStamps(product),
  }));
}

export const toProductOptionGroup = (
  group: OptionGroupRow,
  items: OptionItemRow[],
): ProductOptionGroup => ({
  id: group.id,
  name: group.name,
  minSelect: group.minSelect,
  maxSelect: group.maxSelect,
  sort: group.sort,
  active: group.active,
  items: items.map(toProductOptionItem),
  ...toStamps(group),
});

export function toStaffProductCatalog(rows: FullProductCatalogRows): StaffProductCatalog {
  const itemsByGroup = groupBy(rows.optionItems, (item) => item.groupId);
  return {
    categories: rows.categories.map(toProductCategory),
    products: toProducts(rows),
    optionGroups: rows.optionGroups.map((group) =>
      toProductOptionGroup(group, itemsByGroup.get(group.id) ?? []),
    ),
  };
}

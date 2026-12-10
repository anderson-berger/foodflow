// Linhas do banco para o contrato do admin (spec 013, seção 6).
import type {
  Availability,
  MenuCategory,
  MenuGrid,
  MenuIngredient,
  MenuOptionGroup,
  MenuOptionItem,
  MenuProduct,
  MenuSize,
  MenuTier,
  MenuVariant,
  StaffMenu,
} from '@foodflow/contracts';
import { compareProducts } from '@foodflow/menu-pricing';
import { imageUrl } from '../../platform/images/index.js';
import type {
  CategoryRow,
  GridRow,
  IngredientRow,
  OptionGroupRow,
  OptionItemPriceRow,
  OptionItemRow,
  OptionLinkRow,
  ProductIngredientRow,
  ProductPriceRow,
  ProductRow,
  SizeRow,
  StaffMenuRows,
  TierPriceRow,
  TierRow,
  VariantRow,
} from './menu.repository.js';

const iso = (date: Date): string => date.toISOString();
const stamps = (row: { createdAt: Date; updatedAt: Date }) => ({
  createdAt: iso(row.createdAt),
  updatedAt: iso(row.updatedAt),
});

const collator = new Intl.Collator('pt-BR');

export const toMenuSize = (row: SizeRow): MenuSize => ({
  id: row.id,
  gridId: row.gridId,
  name: row.name,
  diameterCm: row.diameterCm,
  slices: row.slices,
  maxParts: row.maxParts,
  sort: row.sort,
  active: row.active,
  version: row.version,
  ...stamps(row),
});

export const toMenuGrid = (row: GridRow, sizes: SizeRow[]): MenuGrid => ({
  id: row.id,
  name: row.name,
  partLabel: row.partLabel,
  partLabelPlural: row.partLabelPlural,
  pricingRule: row.pricingRule as MenuGrid['pricingRule'],
  fractionOptionPricing: row.fractionOptionPricing as MenuGrid['fractionOptionPricing'],
  allowMixedCategories: row.allowMixedCategories,
  sort: row.sort,
  sizes: sizes.map(toMenuSize),
  version: row.version,
  ...stamps(row),
});

/** Os preços saem na ordem dos tamanhos da grade; sizes já vem por (sort, name). */
export function toMenuTier(row: TierRow, sizes: SizeRow[], prices: TierPriceRow[]): MenuTier {
  const own = new Map(
    prices.filter((price) => price.tierId === row.id).map((price) => [price.sizeId, price]),
  );
  return {
    id: row.id,
    gridId: row.gridId,
    name: row.name,
    sort: row.sort,
    prices: sizes.flatMap((size) => {
      const price = own.get(size.id);
      return price ? [{ sizeId: size.id, priceCents: price.priceCents }] : [];
    }),
    version: row.version,
    ...stamps(row),
  };
}

export const toMenuCategory = (row: CategoryRow, optionGroupIds: string[]): MenuCategory => ({
  id: row.id,
  name: row.name,
  gridId: row.gridId,
  sort: row.sort,
  active: row.active,
  optionGroupIds,
  version: row.version,
  ...stamps(row),
});

export const toMenuIngredient = (row: IngredientRow): MenuIngredient => ({
  id: row.id,
  name: row.name,
  version: row.version,
  ...stamps(row),
});

export const sortIngredients = (rows: IngredientRow[]): IngredientRow[] =>
  [...rows].sort((a, b) => collator.compare(a.name, b.name) || a.id.localeCompare(b.id));

/** `until` só vale enquanto o esgotado é efetivo. */
const toAvailability = (row: { soldOutNow: boolean; soldOutUntil: Date | null }): Availability => ({
  soldOut: row.soldOutNow,
  until: row.soldOutNow && row.soldOutUntil ? row.soldOutUntil.toISOString() : null,
});

export const toMenuVariant = (row: VariantRow): MenuVariant => ({
  id: row.id,
  productId: row.productId,
  name: row.name,
  priceCents: row.priceCents,
  sort: row.sort,
  active: row.active,
  availability: toAvailability(row),
  version: row.version,
  ...stamps(row),
});

/** O que um produto carrega: as linhas dele e os tamanhos da grade da categoria (ou []). */
export interface ProductParts {
  prices: ProductPriceRow[];
  variants: VariantRow[];
  ingredients: ProductIngredientRow[];
  sizes: SizeRow[];
  optionGroupIds: string[];
}

/** Os preços saem na ordem dos tamanhos da grade; variações e ingredientes já vêm ordenados. */
export function toMenuProduct(row: ProductRow, parts: ProductParts): MenuProduct {
  const own = new Map(parts.prices.map((price) => [price.sizeId, price.priceCents]));
  return {
    id: row.id,
    categoryId: row.categoryId,
    name: row.name,
    description: row.description,
    color: row.color,
    featured: row.featured,
    active: row.active,
    availability: toAvailability(row),
    photoUrl: row.photoKey === null ? null : imageUrl(row.photoKey),
    tierId: row.tierId,
    prices: parts.sizes.flatMap((size) => {
      const priceCents = own.get(size.id);
      return priceCents === undefined ? [] : [{ sizeId: size.id, priceCents }];
    }),
    variants: parts.variants.map(toMenuVariant),
    ingredientIds: parts.ingredients.map((link) => link.ingredientId),
    optionGroupIds: parts.optionGroupIds,
    version: row.version,
    ...stamps(row),
  };
}

/** Os preços saem na ordem dos tamanhos da grade do grupo; sizes já vem por (sort, name). */
export function toMenuOptionItem(
  row: OptionItemRow,
  sizes: SizeRow[],
  prices: OptionItemPriceRow[],
): MenuOptionItem {
  const own = new Map(
    prices.filter((price) => price.itemId === row.id).map((price) => [price.sizeId, price]),
  );
  return {
    id: row.id,
    groupId: row.groupId,
    name: row.name,
    priceCents: row.priceCents,
    prices: sizes.flatMap((size) => {
      const price = own.get(size.id);
      return price ? [{ sizeId: size.id, priceCents: price.priceCents }] : [];
    }),
    variantId: row.variantId,
    sort: row.sort,
    active: row.active,
    availability: toAvailability(row),
    version: row.version,
    ...stamps(row),
  };
}

export const toMenuOptionGroup = (
  row: OptionGroupRow,
  items: MenuOptionItem[],
): MenuOptionGroup => ({
  id: row.id,
  name: row.name,
  minSelect: row.minSelect,
  maxSelect: row.maxSelect,
  gridId: row.gridId,
  allowPerPart: row.allowPerPart,
  sort: row.sort,
  active: row.active,
  items,
  version: row.version,
  ...stamps(row),
});

/** Os grupos ligados a uma categoria ou a um produto, na ordem da ligação. */
export const linkedGroupIds = (
  links: OptionLinkRow[],
  target: { categoryId: string } | { productId: string },
): string[] =>
  links
    .filter((link) =>
      'categoryId' in target
        ? link.categoryId === target.categoryId
        : link.productId === target.productId,
    )
    .map((link) => link.groupId);

export function toStaffMenu(rows: StaffMenuRows): StaffMenu {
  const sizesOf = (gridId: string) => rows.sizes.filter((size) => size.gridId === gridId);
  return {
    grids: rows.grids.map((grid) => toMenuGrid(grid, sizesOf(grid.id))),
    // grids já vem por (sort, name): as faixas seguem a ordem da grade.
    tiers: rows.grids.flatMap((grid) =>
      rows.tiers
        .filter((tier) => tier.gridId === grid.id)
        .map((tier) => toMenuTier(tier, sizesOf(grid.id), rows.tierPrices)),
    ),
    categories: rows.categories.map((category) =>
      toMenuCategory(category, linkedGroupIds(rows.optionLinks, { categoryId: category.id })),
    ),
    ingredients: sortIngredients(rows.ingredients).map(toMenuIngredient),
    products: rows.categories.flatMap((category) =>
      rows.products
        .filter((product) => product.categoryId === category.id)
        .sort(compareProducts)
        .map((product) =>
          toMenuProduct(product, {
            prices: rows.productPrices.filter((price) => price.productId === product.id),
            variants: rows.variants.filter((variant) => variant.productId === product.id),
            ingredients: rows.productIngredients.filter((link) => link.productId === product.id),
            sizes: category.gridId ? sizesOf(category.gridId) : [],
            optionGroupIds: linkedGroupIds(rows.optionLinks, { productId: product.id }),
          }),
        ),
    ),
    optionGroups: rows.optionGroups.map((group) => {
      const sizes = group.gridId ? sizesOf(group.gridId) : [];
      return toMenuOptionGroup(
        group,
        rows.optionItems
          .filter((item) => item.groupId === group.id)
          .map((item) => toMenuOptionItem(item, sizes, rows.optionItemPrices)),
      );
    }),
  };
}

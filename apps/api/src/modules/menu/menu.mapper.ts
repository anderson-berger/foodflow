// Linhas do banco para o contrato do admin (spec 013, seção 6).
import type {
  MenuCategory,
  MenuGrid,
  MenuIngredient,
  MenuSize,
  MenuTier,
  StaffMenu,
} from '@foodflow/contracts';
import type {
  CategoryRow,
  GridRow,
  IngredientRow,
  SizeRow,
  StaffMenuRows,
  TierPriceRow,
  TierRow,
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

export const toMenuCategory = (row: CategoryRow): MenuCategory => ({
  id: row.id,
  name: row.name,
  gridId: row.gridId,
  sort: row.sort,
  active: row.active,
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
    categories: rows.categories.map(toMenuCategory),
    ingredients: sortIngredients(rows.ingredients).map(toMenuIngredient),
  };
}

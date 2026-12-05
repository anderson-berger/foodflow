// Linhas do banco → contrato. Campo por campo: uma coluna nova não vaza na resposta.
import type {
  Availability,
  FractionOptionPricing,
  OptionGroup,
  OptionItem,
  PizzaCategory,
  PizzaFlavor,
  PizzaSettings,
  PizzaSize,
  PriceTier,
  PricingRule,
  PublicPizzaCatalog,
  StaffPizzaCatalog,
} from '@foodflow/contracts';
import { imageUrl } from '../../platform/images/index.js';
import type { ActiveCatalogRows, SettingsRow } from './pizza-catalog.repository.js';

/** O banco guarda a chave; a URL sai de imageUrl. */
const toPhotoUrl = (key: string | null): string | null => (key === null ? null : imageUrl(key));

/** Sem linha em pizza_settings, valem estes (spec 001, seção 4). */
const DEFAULT_SETTINGS: PublicPizzaCatalog['settings'] = {
  pricingRule: 'highest',
  fractionOptionPricing: 'full',
  allowMixedCategories: true,
};

const toPrice = (row: { sizeId: string; priceCents: number }) => ({
  sizeId: row.sizeId,
  priceCents: row.priceCents,
});

// Os checks do banco garantem os valores dos tipos afirmados aqui.
const toSettingsValues = (row: SettingsRow): PublicPizzaCatalog['settings'] => ({
  pricingRule: row.pricingRule as PricingRule,
  fractionOptionPricing: row.fractionOptionPricing as FractionOptionPricing,
  allowMixedCategories: row.allowMixedCategories,
});

const toAvailability = (row: { soldOutNow: boolean; soldOutUntil: Date | null }): Availability => ({
  soldOut: row.soldOutNow,
  until: row.soldOutNow && row.soldOutUntil ? row.soldOutUntil.toISOString() : null,
});

const toStamps = (row: { version: number; createdAt: Date; updatedAt: Date }) => ({
  version: row.version,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export function toPublicCatalog(rows: ActiveCatalogRows): PublicPizzaCatalog {
  const { settings } = rows;
  return {
    settings: settings ? toSettingsValues(settings) : { ...DEFAULT_SETTINGS },
    sizes: rows.sizes.map((size) => ({
      id: size.id,
      name: size.name,
      diameterCm: size.diameterCm,
      slices: size.slices,
      maxFlavors: size.maxFlavors,
    })),
    tiers: rows.tiers.map((tier) => ({
      id: tier.id,
      name: tier.name,
      prices: rows.tierPrices.filter((price) => price.tierId === tier.id).map(toPrice),
    })),
    flavors: rows.flavors.map((flavor) => ({
      id: flavor.id,
      name: flavor.name,
      description: flavor.description,
      category: flavor.category as PizzaCategory,
      tierId: flavor.tierId,
      color: flavor.color,
      featured: flavor.featured,
      photoUrl: toPhotoUrl(flavor.photoKey),
      soldOut: flavor.soldOutNow,
    })),
    optionGroups: rows.optionGroups
      .map((group) => ({
        id: group.id,
        name: group.name,
        minSelect: group.minSelect,
        maxSelect: group.maxSelect,
        allowPerFraction: group.allowPerFraction,
        items: rows.optionItems
          .filter((item) => item.groupId === group.id)
          .map((item) => ({
            id: item.id,
            name: item.name,
            soldOut: item.soldOutNow,
            prices: rows.optionItemPrices.filter((price) => price.itemId === item.id).map(toPrice),
          })),
      }))
      // Grupo sem nenhuma opção ativa não aparece (6.1).
      .filter((group) => group.items.length > 0),
  };
}

// ── Admin ──────────────────────────────────────────────────────────

type Rows = ActiveCatalogRows;
type Price = { sizeId: string; priceCents: number };

export function toPizzaSize(row: Rows['sizes'][number]): PizzaSize {
  return {
    id: row.id,
    name: row.name,
    diameterCm: row.diameterCm,
    slices: row.slices,
    maxFlavors: row.maxFlavors,
    sort: row.sort,
    active: row.active,
    ...toStamps(row),
  };
}

export function toPriceTier(row: Rows['tiers'][number], prices: Price[]): PriceTier {
  return {
    id: row.id,
    name: row.name,
    prices: prices.map(toPrice),
    sort: row.sort,
    ...toStamps(row),
  };
}

export function toPizzaFlavor(row: Rows['flavors'][number]): PizzaFlavor {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category as PizzaCategory,
    tierId: row.tierId,
    color: row.color,
    featured: row.featured,
    photoUrl: toPhotoUrl(row.photoKey),
    availability: toAvailability(row),
    sort: row.sort,
    active: row.active,
    ...toStamps(row),
  };
}

export function toOptionGroup(row: Rows['optionGroups'][number]): OptionGroup {
  return {
    id: row.id,
    name: row.name,
    minSelect: row.minSelect,
    maxSelect: row.maxSelect,
    allowPerFraction: row.allowPerFraction,
    sort: row.sort,
    active: row.active,
    ...toStamps(row),
  };
}

export function toOptionItem(row: Rows['optionItems'][number], prices: Price[]): OptionItem {
  return {
    id: row.id,
    groupId: row.groupId,
    name: row.name,
    prices: prices.map(toPrice),
    availability: toAvailability(row),
    sort: row.sort,
    active: row.active,
    ...toStamps(row),
  };
}

/** Sem linha: os padrões, com version 0 e sem datas. */
export function toPizzaSettings(row: SettingsRow | undefined): PizzaSettings {
  if (!row) return { ...DEFAULT_SETTINGS, version: 0, createdAt: null, updatedAt: null };
  return { ...toSettingsValues(row), ...toStamps(row) };
}

export function toStaffCatalog(rows: Rows): StaffPizzaCatalog {
  return {
    settings: toPizzaSettings(rows.settings),
    sizes: rows.sizes.map(toPizzaSize),
    tiers: rows.tiers.map((tier) =>
      toPriceTier(
        tier,
        rows.tierPrices.filter((price) => price.tierId === tier.id),
      ),
    ),
    flavors: rows.flavors.map(toPizzaFlavor),
    // No admin, o grupo vazio também aparece.
    optionGroups: rows.optionGroups.map((group) => ({
      ...toOptionGroup(group),
      items: rows.optionItems
        .filter((item) => item.groupId === group.id)
        .map((item) =>
          toOptionItem(
            item,
            rows.optionItemPrices.filter((price) => price.itemId === item.id),
          ),
        ),
    })),
  };
}

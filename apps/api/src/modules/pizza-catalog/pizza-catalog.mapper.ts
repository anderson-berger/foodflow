// Linhas do banco → contrato. Campo por campo: uma coluna nova não vaza na resposta.
import type {
  FractionOptionPricing,
  PizzaCategory,
  PricingRule,
  PublicPizzaCatalog,
} from '@foodflow/contracts';
import type { ActiveCatalogRows } from './pizza-catalog.repository.js';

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

export function toPublicCatalog(rows: ActiveCatalogRows): PublicPizzaCatalog {
  const { settings } = rows;
  return {
    // Os checks do banco garantem os valores dos tipos afirmados aqui.
    settings: settings
      ? {
          pricingRule: settings.pricingRule as PricingRule,
          fractionOptionPricing: settings.fractionOptionPricing as FractionOptionPricing,
          allowMixedCategories: settings.allowMixedCategories,
        }
      : { ...DEFAULT_SETTINGS },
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
            prices: rows.optionItemPrices.filter((price) => price.itemId === item.id).map(toPrice),
          })),
      }))
      // Grupo sem nenhuma opção ativa não aparece (6.1).
      .filter((group) => group.items.length > 0),
  };
}

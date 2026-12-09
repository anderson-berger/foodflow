// Lista de sabores: filtro por categoria, estado de cada sabor e contadores.
import type { PizzaCategory, PizzaFlavor, StaffPizzaCatalog } from '@foodflow/contracts';

export type FlavorFilter = 'all' | PizzaCategory;

export interface FlavorStatus {
  tone: 'success' | 'attention' | 'neutral';
  label: string;
}

const CATEGORY_LABELS: [PizzaCategory, string][] = [
  ['savory', 'Salgadas'],
  ['sweet', 'Doces'],
];

/** Desativado vale mais que esgotado: o sabor desativado nem aparece na loja. */
export function flavorStatus(flavor: PizzaFlavor): FlavorStatus {
  if (!flavor.active) return { tone: 'neutral', label: 'Desativado' };
  if (flavor.availability.soldOut) return { tone: 'attention', label: 'Esgotado hoje' };
  return { tone: 'success', label: 'À venda' };
}

/** "Todas" e só as categorias que têm sabor, cada uma com a contagem. */
export function flavorFilters({ flavors }: StaffPizzaCatalog) {
  return [
    { value: 'all' as FlavorFilter, label: 'Todas', count: flavors.length },
    ...CATEGORY_LABELS.map(([value, label]) => ({
      value,
      label,
      count: flavors.filter((flavor) => flavor.category === value).length,
    })).filter((filter) => filter.count > 0),
  ];
}

/** Os sabores do filtro, na ordem do catálogo, com a faixa e o estado. */
export function flavorRows({ flavors, tiers }: StaffPizzaCatalog, filter: FlavorFilter) {
  return flavors
    .filter((flavor) => filter === 'all' || flavor.category === filter)
    .map((flavor) => ({
      flavor,
      tierName: tiers.find((tier) => tier.id === flavor.tierId)?.name ?? '',
      status: flavorStatus(flavor),
    }));
}

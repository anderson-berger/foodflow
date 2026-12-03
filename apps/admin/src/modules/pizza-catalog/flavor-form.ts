// Formulário de sabor: valores da tela ↔ contrato.
import type { NewPizzaFlavor } from '@foodflow/api-client';
import {
  FlavorColor,
  type PizzaCategory,
  type PizzaFlavor,
  type StaffPizzaCatalog,
  type UpdatePizzaFlavorInput,
} from '@foodflow/contracts';
import { nameError } from './price-matrix';

export interface FlavorFormValues {
  name: string;
  description: string;
  category: PizzaCategory;
  tierId: string | null;
  /** null: sem cor (decisão 63). O input de cor não tem estado vazio. */
  color: string | null;
  featured: boolean;
  sort: number;
}

/** O valor inicial do próprio input de cor do navegador, para quem toca em "Escolher cor". */
export const PICKER_START = '#000000';

/** Sem sabor, os valores de um novo: primeira faixa e fim da lista. */
export function toFlavorForm(
  flavor?: PizzaFlavor,
  catalog?: Pick<StaffPizzaCatalog, 'tiers' | 'flavors'>,
): FlavorFormValues {
  if (!flavor) {
    return {
      name: '',
      description: '',
      category: 'savory',
      tierId: catalog?.tiers[0]?.id ?? null,
      color: null,
      featured: false,
      sort: Math.max(0, ...(catalog?.flavors.map((other) => other.sort) ?? [])) + 10,
    };
  }
  const { name, description, category, tierId, color, featured, sort } = flavor;
  return { name, description, category, tierId, color, featured, sort };
}

const trimmed = (values: FlavorFormValues) => ({
  ...values,
  name: values.name.trim(),
  description: values.description.trim(),
});

/** Chame depois de flavorFormErrors: aqui a faixa já foi escolhida. */
export function toCreateFlavor(values: FlavorFormValues): NewPizzaFlavor {
  return { ...trimmed(values), tierId: values.tierId ?? '' };
}

/** Só o que mudou, mais o version; null se nada mudou. */
export function flavorChanges(
  original: PizzaFlavor,
  values: FlavorFormValues,
): UpdatePizzaFlavorInput | null {
  const input = trimmed(values);
  const changed = (Object.keys(input) as (keyof FlavorFormValues)[]).filter(
    (key) => input[key] !== original[key],
  );
  if (changed.length === 0) return null;
  return {
    version: original.version,
    ...Object.fromEntries(changed.map((key) => [key, input[key]])),
  };
}

export function flavorFormErrors(
  values: FlavorFormValues,
): Partial<Record<keyof FlavorFormValues, string>> {
  const errors: Partial<Record<keyof FlavorFormValues, string>> = {};
  const name = nameError(values.name, 60);
  if (name) errors.name = name;
  if (values.description.trim().length > 300) errors.description = 'No máximo 300 letras';
  if (values.tierId === null) errors.tierId = 'Escolha a faixa';
  if (values.color !== null && !FlavorColor.safeParse(values.color).success) {
    errors.color = 'Use uma cor no formato #rrggbb';
  }
  // Com o campo apagado, o QInput numérico entrega texto vazio.
  if (!Number.isInteger(values.sort) || values.sort < 0 || values.sort > 10_000) {
    errors.sort = 'De 0 a 10000';
  }
  return errors;
}

const TITLES: [PizzaCategory, string][] = [
  ['savory', 'Salgadas'],
  ['sweet', 'Doces'],
];

/** As seções da lista, cada uma só se tiver sabor, na ordem do catálogo. */
export function flavorSections({ flavors, tiers }: StaffPizzaCatalog) {
  const rows = flavors.map((flavor) => ({
    flavor,
    tierName: tiers.find((tier) => tier.id === flavor.tierId)?.name ?? '',
  }));
  return TITLES.map(([category, title]) => ({
    category,
    title,
    rows: rows.filter((row) => row.flavor.category === category),
  })).filter((section) => section.rows.length > 0);
}

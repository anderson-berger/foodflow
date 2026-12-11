// Formulário da grade e resumo das regras. Os textos de ajuda vêm do RulesTab do pizza-catalog.
import type {
  FractionOptionPricing,
  MenuGrid,
  PricingRule,
  UpdateGridInput,
} from '@foodflow/contracts';

export interface GridFormValues {
  name: string;
  partLabel: string;
  partLabelPlural: string;
  pricingRule: PricingRule;
  fractionOptionPricing: FractionOptionPricing;
  allowMixedCategories: boolean;
}

export const PRICING_RULES = [
  { value: 'highest', title: 'Cobra o maior' },
  { value: 'average', title: 'Cobra a média' },
];

export const FRACTION_PRICING = [
  { value: 'full', title: 'Preço inteiro' },
  { value: 'proportional', title: 'Proporcional' },
];

/** Sem grade, os valores de uma nova: a pizza, que é o caso comum. */
export function toGridForm(grid?: MenuGrid): GridFormValues {
  if (!grid) {
    return {
      name: '',
      partLabel: 'sabor',
      partLabelPlural: 'sabores',
      pricingRule: 'highest',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
    };
  }
  return {
    name: grid.name,
    partLabel: grid.partLabel,
    partLabelPlural: grid.partLabelPlural,
    pricingRule: grid.pricingRule,
    fractionOptionPricing: grid.fractionOptionPricing,
    allowMixedCategories: grid.allowMixedCategories,
  };
}

export function toGridInput(form: GridFormValues): GridFormValues {
  return {
    ...form,
    name: form.name.trim(),
    partLabel: form.partLabel.trim(),
    partLabelPlural: form.partLabelPlural.trim(),
  };
}

/** Só o que mudou, mais o version; null se nada mudou. */
export function gridChanges(original: MenuGrid, form: GridFormValues): UpdateGridInput | null {
  const input = toGridInput(form);
  const changed = (Object.keys(input) as (keyof GridFormValues)[]).filter(
    (key) => input[key] !== original[key],
  );
  if (changed.length === 0) return null;
  return {
    version: original.version,
    ...Object.fromEntries(changed.map((key) => [key, input[key]])),
  };
}

const textError = (value: string, max: number) => {
  const { length } = value.trim();
  return length >= 1 && length <= max ? undefined : `De 1 a ${max} letras`;
};

/** Os erros de cada campo de texto com problema; vazio se o formulário está certo. */
export function gridFormErrors(
  form: GridFormValues,
): Partial<Record<'name' | 'partLabel' | 'partLabelPlural', string>> {
  const errors: Partial<Record<'name' | 'partLabel' | 'partLabelPlural', string>> = {};
  const name = textError(form.name, 40);
  const partLabel = textError(form.partLabel, 20);
  const partLabelPlural = textError(form.partLabelPlural, 20);
  if (name) errors.name = name;
  if (partLabel) errors.partLabel = partLabel;
  if (partLabelPlural) errors.partLabelPlural = partLabelPlural;
  return errors;
}

/** "Divide em até 3 sabores · cobra o maior". Conta só os tamanhos ativos, se houver algum. */
export function gridSummary(grid: MenuGrid): string {
  const active = grid.sizes.filter((size) => size.active);
  const sizes = active.length > 0 ? active : grid.sizes;
  const most = Math.max(1, ...sizes.map((size) => size.maxParts));
  const split = most === 1 ? 'Não divide' : `Divide em até ${most} ${grid.partLabelPlural}`;
  const rule = grid.pricingRule === 'highest' ? 'cobra o maior' : 'cobra a média';
  return `${split} · ${rule}`;
}

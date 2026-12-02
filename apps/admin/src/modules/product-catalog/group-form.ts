// Linha de grupo e de opção: valores da tela ↔ contrato.
import type { ProductOptionGroup, UpdateProductOptionGroupInput } from '@foodflow/contracts';
import {
  toVariantForm,
  toVariantInput,
  variantChanges,
  variantError,
  type VariantFormValues,
} from './variant-form';

export interface GroupFormValues {
  name: string;
  minSelect: number;
  maxSelect: number;
}

export function toGroupForm(group?: ProductOptionGroup): GroupFormValues {
  return group
    ? { name: group.name, minSelect: group.minSelect, maxSelect: group.maxSelect }
    : { name: '', minSelect: 0, maxSelect: 1 };
}

const inRange = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;

/** A primeira mensagem de erro, ou null. */
export function groupError({ name, minSelect, maxSelect }: GroupFormValues): string | null {
  if (name.trim() === '') return 'Informe o nome';
  if (!inRange(minSelect, 0, 20)) return 'O mínimo vai de 0 a 20';
  if (!inRange(maxSelect, 1, 20)) return 'O máximo vai de 1 a 20';
  if (minSelect > maxSelect) return 'O mínimo passa do máximo';
  return null;
}

/** Só com o form válido. */
export const toGroupInput = (values: GroupFormValues) => ({
  name: values.name.trim(),
  minSelect: values.minSelect,
  maxSelect: values.maxSelect,
});

/** Só o que mudou, sem o version. O mínimo e o máximo vão juntos: o contrato exige. */
export function groupChanges(
  before: ProductOptionGroup,
  values: GroupFormValues,
): Omit<UpdateProductOptionGroupInput, 'version'> | null {
  const input = toGroupInput(values);
  const ruleChanged = input.minSelect !== before.minSelect || input.maxSelect !== before.maxSelect;
  const changes = {
    ...(input.name !== before.name && { name: input.name }),
    ...(ruleChanged && { minSelect: input.minSelect, maxSelect: input.maxSelect }),
  };
  return Object.keys(changes).length === 0 ? null : changes;
}

// A opção tem a mesma forma da variação: nome e preço em texto.
export type ItemFormValues = VariantFormValues;
export const toItemForm = toVariantForm;
export const itemError = variantError;
export const toItemInput = toVariantInput;
export const itemChanges = variantChanges;

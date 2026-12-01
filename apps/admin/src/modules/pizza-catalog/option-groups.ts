// Grupos de opções: texto da regra de escolha e formulário ↔ contrato.
import type { NewOptionGroup } from '@foodflow/api-client';
import type { OptionGroup, UpdateOptionGroupInput } from '@foodflow/contracts';
import { nameError } from './price-matrix';

export function groupRuleText(minSelect: number, maxSelect: number): string {
  if (minSelect === 0) return `Opcional · até ${maxSelect}`;
  if (minSelect === maxSelect) return `Obrigatório · escolha ${minSelect}`;
  return `Obrigatório · de ${minSelect} a ${maxSelect}`;
}

export interface GroupFormValues {
  name: string;
  minSelect: number;
  maxSelect: number;
  allowPerFraction: boolean;
  sort: number;
}

/** Sem grupo, os valores de um novo, que entra no fim da lista. */
export function toGroupForm(
  group?: OptionGroup,
  groups: readonly OptionGroup[] = [],
): GroupFormValues {
  if (!group) {
    const sort = Math.max(0, ...groups.map((other) => other.sort)) + 10;
    return { name: '', minSelect: 0, maxSelect: 1, allowPerFraction: false, sort };
  }
  const { name, minSelect, maxSelect, allowPerFraction, sort } = group;
  return { name, minSelect, maxSelect, allowPerFraction, sort };
}

export const toCreateGroup = (values: GroupFormValues): NewOptionGroup => ({
  ...values,
  name: values.name.trim(),
});

/** Só o que mudou, mais o version; null se nada mudou. */
export function groupChanges(
  original: OptionGroup,
  values: GroupFormValues,
): UpdateOptionGroupInput | null {
  const input = { ...values, name: values.name.trim() };
  const changed = new Set(
    (Object.keys(input) as (keyof GroupFormValues)[]).filter((key) => input[key] !== original[key]),
  );
  if (changed.size === 0) return null;
  // O contrato exige o mínimo e o máximo juntos.
  if (changed.has('minSelect') || changed.has('maxSelect')) {
    changed.add('minSelect').add('maxSelect');
  }
  return {
    version: original.version,
    ...Object.fromEntries([...changed].map((key) => [key, input[key]])),
  };
}

// Com o campo apagado, o QInput numérico entrega texto vazio, que não é inteiro.
const inRange = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;

export function groupFormErrors(
  values: GroupFormValues,
): Partial<Record<keyof GroupFormValues, string>> {
  const errors: Partial<Record<keyof GroupFormValues, string>> = {};
  const name = nameError(values.name);
  if (name) errors.name = name;
  if (!inRange(values.minSelect, 0, 20)) errors.minSelect = 'De 0 a 20';
  if (!inRange(values.maxSelect, 1, 20)) errors.maxSelect = 'De 1 a 20';
  else if (!errors.minSelect && values.minSelect > values.maxSelect) {
    errors.maxSelect = 'Não pode ser menor que o mínimo';
  }
  if (!inRange(values.sort, 0, 10_000)) errors.sort = 'De 0 a 10000';
  return errors;
}

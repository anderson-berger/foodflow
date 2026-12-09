// Formulário de tamanho: valores da tela ↔ contrato.
import type { NewPizzaSize } from '@foodflow/api-client';
import type { PizzaSize, UpdatePizzaSizeInput } from '@foodflow/contracts';

/** Os campos numéricos são texto: é o que o QInput devolve. */
export interface SizeFormValues {
  name: string;
  diameterCm: string;
  slices: string;
  maxFlavors: number;
  sort: string;
}

/** Sem tamanho, os valores de um novo, que entra no fim da lista. */
export function toSizeForm(size?: PizzaSize, sizes: readonly PizzaSize[] = []): SizeFormValues {
  if (!size) {
    const last = Math.max(0, ...sizes.map((other) => other.sort));
    return { name: '', diameterCm: '', slices: '8', maxFlavors: 2, sort: String(last + 10) };
  }
  return {
    name: size.name,
    diameterCm: size.diameterCm === null ? '' : String(size.diameterCm),
    slices: String(size.slices),
    maxFlavors: size.maxFlavors,
    sort: String(size.sort),
  };
}

/** Diâmetro vazio vai como null. */
export function toSizeInput(form: SizeFormValues) {
  const diameter = String(form.diameterCm).trim();
  return {
    name: form.name.trim(),
    diameterCm: diameter === '' ? null : Number(diameter),
    slices: Number(form.slices),
    maxFlavors: form.maxFlavors,
    sort: Number(form.sort),
  } satisfies NewPizzaSize;
}

/** Só o que mudou, mais o version; null se nada mudou. */
export function sizeChanges(
  original: PizzaSize,
  form: SizeFormValues,
): UpdatePizzaSizeInput | null {
  const input = toSizeInput(form);
  const changed = (Object.keys(input) as (keyof typeof input)[]).filter(
    (key) => input[key] !== original[key],
  );
  if (changed.length === 0) return null;
  return {
    version: original.version,
    ...Object.fromEntries(changed.map((key) => [key, input[key]])),
  };
}

const isInt = (value: string, min: number, max: number) => {
  const text = String(value).trim();
  return /^\d+$/.test(text) && Number(text) >= min && Number(text) <= max;
};

/** Regras do QInput: true ou a mensagem. */
export const SIZE_RULES = {
  name: [
    (value: string) =>
      (value.trim().length >= 1 && value.trim().length <= 40) || 'De 1 a 40 letras',
  ],
  diameterCm: [
    (value: string) =>
      String(value).trim() === '' || isInt(value, 10, 80) || 'De 10 a 80, ou vazio',
  ],
  slices: [(value: string) => isInt(value, 1, 24) || 'De 1 a 24'],
  sort: [(value: string) => isInt(value, 0, 10_000) || 'De 0 a 10000'],
};

/** O primeiro erro de cada campo com problema; vazio se o formulário está certo. */
export function sizeFormErrors(
  form: SizeFormValues,
): Partial<Record<keyof typeof SIZE_RULES, string>> {
  const errors: Partial<Record<keyof typeof SIZE_RULES, string>> = {};
  for (const key of Object.keys(SIZE_RULES) as (keyof typeof SIZE_RULES)[]) {
    const results = SIZE_RULES[key].map((rule) => rule(String(form[key])));
    const failed = results.find((result) => result !== true);
    if (typeof failed === 'string') errors[key] = failed;
  }
  return errors;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "30 cm · 6 fatias · até 2 sabores". */
export function sizeCaption({ diameterCm, slices, maxFlavors }: PizzaSize): string {
  return [
    ...(diameterCm === null ? [] : [`${diameterCm} cm`]),
    plural(slices, 'fatia', 'fatias'),
    maxFlavors === 1 ? '1 sabor' : `até ${maxFlavors} sabores`,
  ].join(' · ');
}

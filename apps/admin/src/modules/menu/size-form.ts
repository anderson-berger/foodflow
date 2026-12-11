// Formulário de tamanho: valores da tela ↔ contrato. A ordem é das setas, não do formulário.
// Molde: modules/pizza-catalog/size-form.ts, adaptado ao MenuSize.
import type { MenuSize, UpdateSizeInput } from '@foodflow/contracts';

/** Os campos de texto são o que o QInput devolve. */
export interface SizeFormValues {
  name: string;
  diameterCm: string;
  slices: string;
  maxParts: number;
}

export const MAX_PARTS_OPTIONS = [1, 2, 3, 4];

/** Sem tamanho, os valores de um novo. */
export function toSizeForm(size?: MenuSize): SizeFormValues {
  if (!size) return { name: '', diameterCm: '', slices: '', maxParts: 2 };
  return {
    name: size.name,
    diameterCm: size.diameterCm === null ? '' : String(size.diameterCm),
    slices: size.slices === null ? '' : String(size.slices),
    maxParts: size.maxParts,
  };
}

const orNull = (text: string) => (String(text).trim() === '' ? null : Number(text));

/** Diâmetro e fatias vazios vão como null. */
export function toSizeInput(form: SizeFormValues) {
  return {
    name: form.name.trim(),
    diameterCm: orNull(form.diameterCm),
    slices: orNull(form.slices),
    maxParts: form.maxParts,
  };
}

/** Só o que mudou, mais o version; null se nada mudou. */
export function sizeChanges(original: MenuSize, form: SizeFormValues): UpdateSizeInput | null {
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
const optionalInt = (value: string, min: number, max: number) =>
  String(value).trim() === '' || isInt(value, min, max);

/** O primeiro erro de cada campo com problema; vazio se o formulário está certo. */
export function sizeFormErrors(
  form: SizeFormValues,
): Partial<Record<'name' | 'diameterCm' | 'slices', string>> {
  const errors: Partial<Record<'name' | 'diameterCm' | 'slices', string>> = {};
  const length = form.name.trim().length;
  if (length < 1 || length > 40) errors.name = 'De 1 a 40 letras';
  if (!optionalInt(form.diameterCm, 10, 80)) errors.diameterCm = 'De 10 a 80, ou vazio';
  if (!optionalInt(form.slices, 1, 24)) errors.slices = 'De 1 a 24, ou vazio';
  return errors;
}

/** Ajuda do máximo de partes: com 1 não há divisão. */
export const maxPartsHelp = (maxParts: number, partLabelPlural: string): string =>
  maxParts === 1 ? 'Sem divisão neste tamanho' : `Divide em até ${maxParts} ${partLabelPlural}`;

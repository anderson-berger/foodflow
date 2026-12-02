// Linha de variação (e de opção, que tem a mesma forma): valores da tela ↔ contrato.
// O preço é texto, como digitado ("6,50").
import { formatReais, parseReais } from '../pizza-catalog/money';

export interface VariantFormValues {
  name: string;
  price: string;
}

/** O que variação e opção têm em comum no contrato. */
interface Priced {
  name: string;
  priceCents: number;
}

export function toVariantForm(variant?: Priced): VariantFormValues {
  return variant
    ? { name: variant.name, price: formatReais(variant.priceCents) }
    : { name: '', price: '' };
}

/** A primeira mensagem de erro, ou null. */
export function variantError({ name, price }: VariantFormValues): string | null {
  if (name.trim() === '') return 'Informe o nome';
  if (parseReais(price) === null) return `Preço inválido em ${name.trim()}`;
  return null;
}

/** Só com a linha válida. */
export function toVariantInput(values: VariantFormValues): Priced {
  return { name: values.name.trim(), priceCents: parseReais(values.price) ?? 0 };
}

/** Só o que mudou, sem o version; null se nada mudou. */
export function variantChanges(before: Priced, values: VariantFormValues): Partial<Priced> | null {
  const input = toVariantInput(values);
  const changes = {
    ...(input.name !== before.name && { name: input.name }),
    ...(input.priceCents !== before.priceCents && { priceCents: input.priceCents }),
  };
  return Object.keys(changes).length === 0 ? null : changes;
}

// Formulário da faixa: nome e um preço por tamanho da grade, inativos inclusive.
// Molde: modules/pizza-catalog/price-matrix.ts, sem a matriz inteira e adaptado ao MenuTier.
import type { MenuSize, MenuTier, UpdateTierInput } from '@foodflow/contracts';
import { formatReais, parseReais } from './money';

type SizePrice = MenuTier['prices'][number];

export interface TierFormValues {
  name: string;
  /** sizeId → texto da célula. */
  cells: Record<string, string>;
}

/** Sem faixa, a de criação: tudo vazio. */
export function toTierForm(sizes: readonly MenuSize[], tier?: MenuTier): TierFormValues {
  return {
    name: tier?.name ?? '',
    cells: Object.fromEntries(
      sizes.map((size) => {
        const price = tier?.prices.find((stored) => stored.sizeId === size.id);
        return [size.id, price ? formatReais(price.priceCents) : ''];
      }),
    ),
  };
}

/** Os preços digitados. Célula vazia fica de fora: a API cobra os tamanhos ativos. */
export function tierPrices(form: TierFormValues, sizes: readonly MenuSize[]): SizePrice[] {
  return sizes.flatMap((size) => {
    const priceCents = parseReais(form.cells[size.id] ?? '');
    return priceCents === null ? [] : [{ sizeId: size.id, priceCents }];
  });
}

/** Erro por campo: 'name' ou o id do tamanho. Vazio se o formulário está certo. */
export function tierFormErrors(
  form: TierFormValues,
  sizes: readonly MenuSize[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  const length = form.name.trim().length;
  if (length < 1 || length > 40) errors.name = 'De 1 a 40 letras';
  for (const size of sizes) {
    const text = form.cells[size.id] ?? '';
    if (text.trim() !== '' && parseReais(text) === null) errors[size.id] = 'Valor inválido';
  }
  return errors;
}

/** Só o que mudou, mais o version; null se nada mudou. Os preços vão todos: o PATCH os substitui. */
export function tierChanges(
  original: MenuTier,
  form: TierFormValues,
  sizes: readonly MenuSize[],
): UpdateTierInput | null {
  const name = form.name.trim();
  const prices = tierPrices(form, sizes);
  const pricesChanged =
    prices.length !== original.prices.length ||
    prices.some(
      (price) =>
        original.prices.find((stored) => stored.sizeId === price.sizeId)?.priceCents !==
        price.priceCents,
    );
  if (name === original.name && !pricesChanged) return null;
  return {
    version: original.version,
    ...(name === original.name ? {} : { name }),
    ...(pricesChanged ? { prices } : {}),
  };
}

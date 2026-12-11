// O texto de uma linha da sacola e do resumo do checkout, por tipo de item (spec 013, seção 9).
import type { CartItem } from '@foodflow/store-core';

/** O nome em destaque: o produto do item com variação; nos outros, o resumo da cotação. */
export function lineTitle(item: CartItem): string {
  return item.quote.productName ?? item.quote.summary;
}

/**
 * O que vem embaixo do nome: tamanho ou rótulo e as opções, na ordem da cotação. A ordem
 * (grupos, e dentro de cada grupo a do grupo) é a do `quoteItem`: aqui não se reordena.
 */
export function lineDetail(item: CartItem): string {
  return [item.quote.label, ...item.quote.options.map((option) => option.name)]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
}

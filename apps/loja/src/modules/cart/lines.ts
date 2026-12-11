// O texto de uma linha da sacola e do resumo do checkout, por tipo de item (spec 013, seção 9).
import type { CartItem } from '@foodflow/store-core';

/** O nome em destaque: o produto do item novo com variação; nos outros, o resumo da cotação. */
export function lineTitle(item: CartItem): string {
  if (item.kind === 'item') return item.quote.productName ?? item.quote.summary;
  return item.quote.summary;
}

/** O que vem embaixo do nome: tamanho ou rótulo e as opções; o produto antigo já traz as dele. */
export function lineDetail(item: CartItem): string {
  if (item.kind === 'pizza') {
    return [item.sizeName, ...item.quote.options.map((option) => option.name)].join(' · ');
  }
  if (item.kind === 'item') {
    return [item.quote.label, ...item.quote.options.map((option) => option.name)]
      .filter((part): part is string => Boolean(part))
      .join(' · ');
  }
  return '';
}

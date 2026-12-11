// O texto das linhas da sacola e do resumo, por tipo de item (spec 013, seção 9).
import type { MenuItemInput } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import type { CartItem } from '@foodflow/store-core';
import { describe, expect, it } from 'vitest';
import { lineDetail, lineTitle } from '../modules/cart/lines';
import { DEMO_MENU, MENU_ID as ID } from '@foodflow/store-core/testing';

function itemOf(input: MenuItemInput): CartItem {
  const result = quoteItem(DEMO_MENU, input);
  if (!result.ok) throw new Error(result.error);
  return { id: 'a', kind: 'item', input, quote: result.quote };
}

describe('linha do item novo', () => {
  it('com variação: o nome do produto, o rótulo e as opções', () => {
    const item = itemOf({
      kind: 'variant',
      productId: ID.coca,
      variantId: ID.coca2l,
      options: [],
      quantity: 1,
    });

    expect(lineTitle(item)).toBe('Coca-Cola');
    expect(lineDetail(item)).toBe('2 L');
  });

  it('com variação única: sem rótulo, só as opções', () => {
    const item = itemOf({
      kind: 'variant',
      productId: ID.combo,
      variantId: ID.comboUnico,
      options: [{ itemId: ID.combo2l }],
      quantity: 1,
    });

    expect(lineTitle(item)).toBe('Combo X-Burger');
    expect(lineDetail(item)).toBe('Coca-Cola 2 L');
  });

  it('com tamanho: o resumo das partes, o tamanho e as opções', () => {
    const item = itemOf({
      kind: 'sized',
      sizeId: ID.media,
      parts: [
        { position: 0, productId: ID.calabresa },
        { position: 1, productId: ID.margherita },
      ],
      options: [{ itemId: ID.catupiry }, { itemId: ID.bacon, parts: [0] }],
      quantity: 1,
    });

    expect(lineTitle(item)).toBe('1/2 Calabresa · 1/2 Margherita');
    expect(lineDetail(item)).toBe('Média · Catupiry · Bacon');
  });

  it('o resumo mostra as opções na ordem da cotação, sem reordenar', () => {
    const item = itemOf({
      kind: 'sized',
      sizeId: ID.media,
      parts: [{ position: 0, productId: ID.calabresa }],
      options: [{ itemId: ID.catupiry }, { itemId: ID.bacon }, { itemId: ID.azeitona }],
      quantity: 1,
    });
    expect(lineDetail(item)).toBe('Média · Catupiry · Bacon · Azeitona preta');

    // Uma cotação com as opções em outra ordem sai nessa mesma ordem: a linha não reordena.
    const reversed: CartItem = {
      ...item,
      quote: { ...item.quote, options: [...item.quote.options].reverse() },
    };
    expect(lineDetail(reversed)).toBe('Média · Azeitona preta · Bacon · Catupiry');
  });
});

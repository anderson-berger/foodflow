import type { MenuItemInput } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useCartStore } from '../src/index.js';
import { DEMO_MENU, MENU_ID as ID } from '../testing/index.js';

function inputOf(productId: string): MenuItemInput {
  return {
    kind: 'sized',
    sizeId: ID.media,
    parts: [{ position: 0, productId }],
    options: [{ itemId: ID.semBorda }],
    quantity: 1,
  };
}

function quoteOf(productId: string) {
  const result = quoteItem(DEMO_MENU, inputOf(productId));
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

const FLAVOR = { calabresa: ID.calabresa, quatroQueijos: ID.quatroQueijos };

beforeEach(() => setActivePinia(createPinia()));

describe('carrinho', () => {
  it('conta os itens e soma os totais', () => {
    const cart = useCartStore();
    expect([cart.count, cart.totalCents]).toEqual([0, 0]);

    cart.addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
    cart.addItem(inputOf(FLAVOR.quatroQueijos), quoteOf(FLAVOR.quatroQueijos));

    expect(cart.count).toBe(2);
    expect(cart.totalCents).toBe(
      quoteOf(FLAVOR.calabresa).totalCents + quoteOf(FLAVOR.quatroQueijos).totalCents,
    );
    expect(new Set(cart.items.map((item) => item.id)).size).toBe(2);
  });

  it('remove só o item escolhido', () => {
    const cart = useCartStore();
    cart.addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
    cart.addItem(inputOf(FLAVOR.quatroQueijos), quoteOf(FLAVOR.quatroQueijos));

    cart.remove(cart.items[0]!.id);

    expect(cart.items.map((item) => item.quote.summary)).toEqual([
      quoteOf(FLAVOR.quatroQueijos).summary,
    ]);
    expect(cart.totalCents).toBe(quoteOf(FLAVOR.quatroQueijos).totalCents);
  });

  describe('remover com desfazer', () => {
    function three() {
      const cart = useCartStore();
      cart.addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
      cart.addItem(inputOf(FLAVOR.quatroQueijos), quoteOf(FLAVOR.quatroQueijos));
      cart.addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
      return cart;
    }

    it('Q1: remove devolve o item e a posição; id que não existe devolve null', () => {
      const cart = three();
      const [, middle] = cart.items;

      expect(cart.remove(middle!.id)).toEqual({ item: middle, index: 1 });
      expect(cart.count).toBe(2);
      expect(cart.items.some((item) => item.id === middle!.id)).toBe(false);
      expect(cart.remove('nao-existe')).toBeNull();
      expect(cart.count).toBe(2);
    });

    it('Q2: restore devolve o item à mesma posição e salva no aparelho', () => {
      const cart = three();
      const ids = cart.items.map((item) => item.id);
      const removed = cart.remove(ids[1]!)!;

      cart.restore(removed.item, removed.index);

      expect(cart.items.map((item) => item.id)).toEqual(ids);
      setActivePinia(createPinia());
      expect(useCartStore().items.map((item) => item.id)).toEqual(ids);
    });

    it('Q3: restore não duplica e manda para o fim se o índice passou da lista', () => {
      const cart = three();
      const ids = cart.items.map((item) => item.id);
      cart.restore(cart.items[0]!, 0);
      expect(cart.items.map((item) => item.id)).toEqual(ids);

      const removed = cart.remove(ids[0]!)!;
      cart.restore(removed.item, 9);
      expect(cart.items.map((item) => item.id)).toEqual([ids[1], ids[2], ids[0]]);
    });

    it('replaceItem troca entrada e cotação, mantendo id e posição', () => {
      const cart = three();
      const ids = cart.items.map((item) => item.id);
      const quote = { ...quoteOf(FLAVOR.quatroQueijos), totalCents: 11580 };

      cart.replaceItem(ids[1]!, { ...inputOf(FLAVOR.quatroQueijos), quantity: 2 }, quote);

      expect(cart.items.map((item) => item.id)).toEqual(ids);
      expect(cart.items[1]!.input.quantity).toBe(2);
      expect(cart.items[1]!.quote.totalCents).toBe(11580);
      cart.replaceItem('nao-existe', inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
      expect(cart.count).toBe(3);
    });
  });
});

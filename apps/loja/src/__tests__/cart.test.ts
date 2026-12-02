import { quotePizza } from '@foodflow/pizza-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useCartStore } from '../stores/cart';
import { DEMO_CATALOG, FLAVOR, ITEM, SIZE } from '@foodflow/store-core/testing';

function quoteOf(flavorId: string) {
  const result = quotePizza(DEMO_CATALOG, {
    sizeId: SIZE.media,
    fractions: [{ position: 0, flavorId }],
    options: [{ itemId: ITEM.semBorda }],
    quantity: 1,
  });
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

beforeEach(() => setActivePinia(createPinia()));

describe('carrinho', () => {
  it('conta os itens e soma os totais', () => {
    const cart = useCartStore();
    expect([cart.count, cart.totalCents]).toEqual([0, 0]);

    cart.add('Média', quoteOf(FLAVOR.calabresa));
    cart.add('Média', quoteOf(FLAVOR.quatroQueijos));

    expect(cart.count).toBe(2);
    expect(cart.totalCents).toBe(4990 + 5790);
    expect(new Set(cart.items.map((item) => item.id)).size).toBe(2);
  });

  it('remove só o item escolhido', () => {
    const cart = useCartStore();
    cart.add('Média', quoteOf(FLAVOR.calabresa));
    cart.add('Média', quoteOf(FLAVOR.quatroQueijos));

    cart.remove(cart.items[0]!.id);

    expect(cart.items.map((item) => item.quote.summary)).toEqual(['Quatro queijos (inteira)']);
    expect(cart.totalCents).toBe(5790);
  });
});

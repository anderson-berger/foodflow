// Carrinho, salvo no aparelho por 24 h desde a última mudança (tarefa 003/T05).
import type { PizzaQuote, ProductQuote } from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import { loadCart, saveCart } from './storage.js';

// Pizza e produto no mesmo carrinho (spec 004, decisão 91).
export type CartItem =
  | { id: string; kind: 'pizza'; sizeName: string; quote: PizzaQuote }
  | { id: string; kind: 'product'; quote: ProductQuote };

export const useCartStore = defineStore('cart', () => {
  const items = shallowRef<CartItem[]>(loadCart());
  const count = computed(() => items.value.length);
  const totalCents = computed(() =>
    items.value.reduce((sum, item) => sum + item.quote.totalCents, 0),
  );

  function set(next: CartItem[]) {
    items.value = next;
    saveCart(next);
  }

  function add(sizeName: string, quote: PizzaQuote) {
    set([...items.value, { id: crypto.randomUUID(), kind: 'pizza', sizeName, quote }]);
  }

  function addProduct(quote: ProductQuote) {
    set([...items.value, { id: crypto.randomUUID(), kind: 'product', quote }]);
  }

  function remove(id: string) {
    set(items.value.filter((item) => item.id !== id));
  }

  return { items, count, totalCents, add, addProduct, remove };
});

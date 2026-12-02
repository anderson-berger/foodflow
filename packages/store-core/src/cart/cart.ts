// Carrinho, salvo no aparelho por 24 h desde a última mudança (tarefa 003/T05).
import type { PizzaQuote } from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import { loadCart, saveCart } from './storage.js';

export interface CartItem {
  id: string;
  sizeName: string;
  quote: PizzaQuote;
}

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
    set([...items.value, { id: crypto.randomUUID(), sizeName, quote }]);
  }

  function remove(id: string) {
    set(items.value.filter((item) => item.id !== id));
  }

  return { items, count, totalCents, add, remove };
});

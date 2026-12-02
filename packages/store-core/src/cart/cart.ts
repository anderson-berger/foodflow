// Carrinho só em memória: recarregar a página esvazia (spec 001, 001c).
import type { PizzaQuote } from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';

export interface CartItem {
  id: string;
  sizeName: string;
  quote: PizzaQuote;
}

export const useCartStore = defineStore('cart', () => {
  const items = shallowRef<CartItem[]>([]);
  const count = computed(() => items.value.length);
  const totalCents = computed(() =>
    items.value.reduce((sum, item) => sum + item.quote.totalCents, 0),
  );

  function add(sizeName: string, quote: PizzaQuote) {
    items.value = [...items.value, { id: crypto.randomUUID(), sizeName, quote }];
  }

  function remove(id: string) {
    items.value = items.value.filter((item) => item.id !== id);
  }

  return { items, count, totalCents, add, remove };
});

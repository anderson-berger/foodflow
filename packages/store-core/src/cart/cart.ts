// Carrinho, salvo no aparelho por 24 h desde a última mudança (tarefa 003/T05).
import type {
  PizzaItemInput,
  PizzaQuote,
  ProductItemInput,
  ProductQuote,
} from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import { loadCart, saveCart } from './storage.js';

// Pizza e produto no mesmo carrinho (spec 004, decisão 91). O item guarda a entrada que
// gerou a cotação (spec 006, decisão 102): é o que o checkout envia ao servidor.
export type CartItem =
  | { id: string; kind: 'pizza'; sizeName: string; input: PizzaItemInput; quote: PizzaQuote }
  | { id: string; kind: 'product'; input: ProductItemInput; quote: ProductQuote };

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

  function add(sizeName: string, input: PizzaItemInput, quote: PizzaQuote) {
    set([...items.value, { id: crypto.randomUUID(), kind: 'pizza', sizeName, input, quote }]);
  }

  function addProduct(input: ProductItemInput, quote: ProductQuote) {
    set([...items.value, { id: crypto.randomUUID(), kind: 'product', input, quote }]);
  }

  function remove(id: string) {
    set(items.value.filter((item) => item.id !== id));
  }

  /** Troca a cotação do item, depois de o servidor cotar de novo (checkout). */
  function updateQuote(id: string, quote: CartItem['quote']) {
    set(items.value.map((item) => (item.id === id ? ({ ...item, quote } as CartItem) : item)));
  }

  function clear() {
    set([]);
  }

  return { items, count, totalCents, add, addProduct, remove, updateQuote, clear };
});

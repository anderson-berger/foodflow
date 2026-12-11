// Carrinho, salvo no aparelho por 24 h desde a última mudança (tarefa 003/T05).
import type { MenuItemInput, MenuQuote } from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import { forgetCoupon, loadCoupon, saveCoupon } from './coupon-storage.js';
import { loadCart, saveCart } from './storage.js';

// O item do cardápio unificado (spec 013, decisões 162 e 176). Ele guarda a entrada que
// gerou a cotação (spec 006, decisão 102): é o que o checkout envia ao servidor.
export type CartItem = { id: string; kind: 'item'; input: MenuItemInput; quote: MenuQuote };

export const useCartStore = defineStore('cart', () => {
  const items = shallowRef<CartItem[]>(loadCart());
  // O cupom vive à parte do carrinho: clear() não mexe nele (spec 008, 9).
  const couponCode = shallowRef<string | null>(loadCoupon());
  const count = computed(() => items.value.length);
  const totalCents = computed(() =>
    items.value.reduce((sum, item) => sum + item.quote.totalCents, 0),
  );

  function set(next: CartItem[]) {
    items.value = next;
    saveCart(next);
  }

  function addItem(input: MenuItemInput, quote: MenuQuote) {
    set([...items.value, { id: crypto.randomUUID(), kind: 'item', input, quote }]);
  }

  /** Tira o item e devolve o que saiu, com a posição, para o Desfazer. */
  function remove(id: string): { item: CartItem; index: number } | null {
    const index = items.value.findIndex((item) => item.id === id);
    const item = items.value[index];
    if (!item) return null;
    set(items.value.filter((candidate) => candidate.id !== id));
    return { item, index };
  }

  /** Põe de volta na posição (ou no fim, se a lista encurtou). Não duplica: se o id já está, não faz nada. */
  function restore(item: CartItem, index: number) {
    if (items.value.some((candidate) => candidate.id === item.id)) return;
    const next = [...items.value];
    next.splice(Math.min(Math.max(index, 0), next.length), 0, item);
    set(next);
  }

  /** Troca a entrada e a cotação de um item, mantendo o id e a posição. */
  function replaceItem(id: string, input: MenuItemInput, quote: MenuQuote) {
    set(items.value.map((item) => (item.id === id ? { ...item, input, quote } : item)));
  }

  /** Troca a cotação do item, depois de o servidor cotar de novo (checkout). */
  function updateQuote(id: string, quote: MenuQuote) {
    set(items.value.map((item) => (item.id === id ? { ...item, quote } : item)));
  }

  function clear() {
    set([]);
  }

  function setCoupon(code: string) {
    couponCode.value = code;
    saveCoupon(code);
  }

  function clearCoupon() {
    couponCode.value = null;
    forgetCoupon();
  }

  return {
    items,
    couponCode,
    count,
    totalCents,
    addItem,
    remove,
    restore,
    replaceItem,
    updateQuote,
    clear,
    setCoupon,
    clearCoupon,
  };
});

// A quantidade de um item do carrinho (spec 003, 6.6): o servidor recota e o preço dele
// vale. Mesmo molde do useAddProduct.
import { ApiError, createApiClient } from '@foodflow/api-client';
import { readonly, shallowRef } from 'vue';
import { useCartStore } from './cart.js';

/** O limite do contrato (z.number().max(50) em PizzaItemInput, ProductItemInput e MenuItemInput). */
export const MAX_ITEM_QUANTITY = 50;

export type QuantityOutcome = 'changed' | 'unchanged' | 'unavailable' | 'failed';

const UNAVAILABLE = 'Este item mudou no cardápio. Remova e adicione de novo.';
const FAILED = 'Não foi possível mudar a quantidade. Tente de novo.';

export function useCartQuantity() {
  const api = createApiClient();
  const cart = useCartStore();

  const pending = shallowRef<ReadonlySet<string>>(new Set());
  const errors = shallowRef<Readonly<Record<string, string>>>({});

  function setPending(id: string, on: boolean) {
    const next = new Set(pending.value);
    if (on) next.add(id);
    else next.delete(id);
    pending.value = next;
  }

  function setError(id: string, message: string | null) {
    const rest = { ...errors.value };
    delete rest[id];
    errors.value = message === null ? rest : { ...rest, [id]: message };
  }

  /** Cota a entrada nova e troca no carrinho, se o item ainda estiver lá. */
  async function requote(id: string, quantity: number) {
    const host = location.hostname;
    const item = cart.items.find((candidate) => candidate.id === id);
    if (!item) return;
    if (item.kind === 'pizza') {
      const input = { ...item.input, quantity };
      const quote = await api.quotePizza(host, input);
      cart.replaceItem(id, input, quote);
    } else if (item.kind === 'product') {
      const input = { ...item.input, quantity };
      const quote = await api.quoteProduct(host, input);
      cart.replaceItem(id, input, quote);
    } else {
      const input = { ...item.input, quantity };
      const quote = await api.quoteMenuItem(host, input);
      cart.replaceItem(id, input, quote);
    }
  }

  async function change(id: string, wanted: number): Promise<QuantityOutcome> {
    const item = cart.items.find((candidate) => candidate.id === id);
    const quantity = Math.min(Math.max(Math.trunc(wanted) || 1, 1), MAX_ITEM_QUANTITY);
    if (!item || item.input.quantity === quantity || pending.value.has(id)) return 'unchanged';

    setPending(id, true);
    setError(id, null);
    try {
      await requote(id, quantity);
      // Se o item saiu durante a recotação, o replaceItem não fez nada.
      const now = cart.items.find((candidate) => candidate.id === id);
      return now?.input.quantity === quantity ? 'changed' : 'unchanged';
    } catch (error) {
      const unavailable = error instanceof ApiError && error.status === 422;
      setError(id, unavailable ? UNAVAILABLE : FAILED);
      return unavailable ? 'unavailable' : 'failed';
    } finally {
      setPending(id, false);
    }
  }

  return { pending: readonly(pending), errors: readonly(errors), change };
}

export type CartQuantity = ReturnType<typeof useCartQuantity>;

// O "Adicionar" do item do cardápio novo (spec 013, seção 9): o servidor confirma o preço
// antes de o item entrar no carrinho.
import { ApiError, createApiClient } from '@foodflow/api-client';
import type { MenuItemInput } from '@foodflow/contracts';
import type { MenuQuoteResult } from '@foodflow/menu-pricing';
import { readonly, shallowRef, watch, type Ref } from 'vue';
import { useCartStore } from '../cart/cart.js';
import { useStorefrontStore } from '../storefront/storefront.js';

// Veio de pizza-builder/useAddToCart.ts (cardápio antigo, removido na spec 013).
export type AddOutcome = 'added' | 'price-changed' | 'catalog-changed' | 'failed';

/** O que o "Adicionar" precisa de um montador: os dois (tamanho e variação) cumprem. */
export interface MenuItemBuilder {
  input: Readonly<Ref<MenuItemInput>>;
  result: Readonly<Ref<MenuQuoteResult>>;
  /** Depois de recarregar o cardápio: tira o que sumiu ou esgotou. */
  prune(): void;
}

const MESSAGES = {
  'price-changed': 'Os preços foram atualizados. Confira o total.',
  'catalog-changed': 'O cardápio mudou. Revise sua escolha.',
  failed: 'Não foi possível adicionar. Tente de novo.',
};

export function useAddMenuItem(builder: MenuItemBuilder) {
  const api = createApiClient();
  const storefront = useStorefrontStore();
  const cart = useCartStore();

  const status = shallowRef<'idle' | 'sending'>('idle');
  const message = shallowRef<string | null>(null);

  // A mensagem some na próxima escolha. Em 'sync', as mudanças do próprio prune passam
  // antes de a mensagem ser escrita, e não a apagam.
  watch(
    () => JSON.stringify(builder.input.value),
    () => (message.value = null),
    { flush: 'sync' },
  );

  async function reloadAndPrune() {
    await storefront.reloadMenu();
    builder.prune();
  }

  async function confirm(): Promise<AddOutcome> {
    // Os dois são de antes do envio: o cliente pode mexer na escolha enquanto espera.
    const input = builder.input.value;
    const local = builder.result.value;
    try {
      const quote = await api.quoteMenuItem(location.hostname, input);
      if (local.ok && quote.unitPriceCents === local.quote.unitPriceCents) {
        // O que vai para o carrinho é o quote do servidor, nunca o local.
        cart.addItem(input, quote);
        return 'added';
      }
      await reloadAndPrune();
      return 'price-changed';
    } catch (error) {
      // 422: produto, variação ou opção esgotados (ou o cardápio mudou de outro jeito).
      if (!(error instanceof ApiError) || error.status !== 422) return 'failed';
      await reloadAndPrune();
      return 'catalog-changed';
    }
  }

  async function add(): Promise<AddOutcome> {
    status.value = 'sending';
    message.value = null;
    // O recarregamento do cardápio também pode falhar.
    const outcome = await confirm().catch((): AddOutcome => 'failed');
    if (outcome !== 'added') message.value = MESSAGES[outcome];
    status.value = 'idle';
    return outcome;
  }

  return { status: readonly(status), message: readonly(message), add };
}

export type AddMenuItem = ReturnType<typeof useAddMenuItem>;

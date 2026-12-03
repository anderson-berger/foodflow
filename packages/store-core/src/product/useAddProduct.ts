// O "Adicionar" do produto (spec 004, 10.1): o servidor confirma o preço antes de o item
// entrar no carrinho. Mesmo molde do useAddToCart, lado a lado.
import { ApiError, createApiClient } from '@foodflow/api-client';
import { readonly, shallowRef, watch } from 'vue';
import { useCartStore } from '../cart/cart.js';
import type { AddOutcome } from '../pizza-builder/useAddToCart.js';
import { useStorefrontStore } from '../storefront/storefront.js';
import type { ProductBuilder } from './useProductBuilder.js';

const MESSAGES = {
  'price-changed': 'Os preços foram atualizados. Confira o total.',
  'catalog-changed': 'O cardápio mudou. Revise o produto.',
  failed: 'Não foi possível adicionar. Tente de novo.',
};

export function useAddProduct(builder: ProductBuilder) {
  const api = createApiClient();
  const storefront = useStorefrontStore();
  const cart = useCartStore();

  const status = shallowRef<'idle' | 'sending'>('idle');
  const message = shallowRef<string | null>(null);

  // A mensagem some na próxima escolha. Em 'sync', as mudanças do próprio pruneUnavailable
  // passam antes de a mensagem ser escrita, e não a apagam.
  watch(
    () => JSON.stringify(builder.input.value),
    () => (message.value = null),
    { flush: 'sync' },
  );

  async function reloadAndPrune() {
    await storefront.reloadProducts();
    builder.pruneUnavailable();
  }

  async function confirm(): Promise<AddOutcome> {
    // Os dois são de antes do envio: o cliente pode mexer na escolha enquanto espera.
    const input = builder.input.value;
    const local = builder.result.value;
    try {
      const quote = await api.quoteProduct(location.hostname, input);
      if (local.ok && quote.unitPriceCents === local.quote.unitPriceCents) {
        // O que vai para o carrinho é o quote do servidor, nunca o local.
        cart.addProduct(input, quote);
        return 'added';
      }
      await reloadAndPrune();
      return 'price-changed';
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 422) return 'failed';
      await reloadAndPrune();
      return 'catalog-changed';
    }
  }

  async function add(): Promise<AddOutcome> {
    status.value = 'sending';
    message.value = null;
    // O recarregamento do catálogo também pode falhar.
    const outcome = await confirm().catch((): AddOutcome => 'failed');
    if (outcome !== 'added') message.value = MESSAGES[outcome];
    status.value = 'idle';
    return outcome;
  }

  return { status: readonly(status), message: readonly(message), add };
}

export type AddProduct = ReturnType<typeof useAddProduct>;

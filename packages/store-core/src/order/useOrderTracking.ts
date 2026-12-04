// A página do pedido sem visual (spec 006, 10.3): busca pelo token e se atualiza enquanto
// o pedido está aberto.
import { ApiError, createApiClient } from '@foodflow/api-client';
import type { PublicOrder } from '@foodflow/contracts';
import { onScopeDispose, readonly, shallowRef } from 'vue';
import { isOpen } from './order-status.js';

export const POLL_MS = 15_000;

export type TrackingState = 'loading' | 'ready' | 'not-found' | 'error';

export function useOrderTracking(token: string) {
  const api = createApiClient();
  const state = shallowRef<TrackingState>(token ? 'loading' : 'not-found');
  const order = shallowRef<PublicOrder | null>(null);
  /** Falha numa atualização, com o pedido já na tela. */
  const offline = shallowRef(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const stop = () => {
    clearInterval(timer);
    timer = undefined;
  };

  async function refresh() {
    try {
      order.value = await api.getPublicOrder(location.hostname, token);
      state.value = 'ready';
      offline.value = false;
      if (!isOpen(order.value.status)) stop();
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
        stop();
        order.value = null;
        state.value = 'not-found';
      } else if (order.value) offline.value = true;
      else {
        stop();
        state.value = 'error';
      }
    }
  }

  async function load() {
    if (!token) return;
    state.value = 'loading';
    await refresh();
    // Só segue consultando se há pedido aberto na tela (o erro inicial para até o "Tentar de novo").
    if (order.value && isOpen(order.value.status) && timer === undefined) {
      timer = setInterval(() => void refresh(), POLL_MS);
    }
  }

  onScopeDispose(stop);
  return { state: readonly(state), order: readonly(order), offline: readonly(offline), load };
}

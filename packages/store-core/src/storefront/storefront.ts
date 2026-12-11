// Loja e cardápio, carregados uma vez e usados por todas as telas.
import { ApiError, createApiClient } from '@foodflow/api-client';
import type { PublicMenu, PublicStore } from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

export type StorefrontStatus = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

export const useStorefrontStore = defineStore('storefront', () => {
  const api = createApiClient();
  const store = shallowRef<PublicStore | null>(null);
  // O cardápio unificado (spec 013).
  const menu = shallowRef<PublicMenu | null>(null);
  const status = shallowRef<StorefrontStatus>('idle');

  // hostname, e nunca host: o endereço da loja é gravado sem porta (spec 000, 10.7).
  const host = () => location.hostname;

  async function load() {
    if (status.value === 'ready') return;
    status.value = 'loading';
    // allSettled: a loja manda no estado. Sem o cardápio, a loja segue 'ready' com menu nulo
    // e as telas mostram o aviso; o 404 só vale se vier da loja.
    const [storeResult, menuResult] = await Promise.allSettled([
      api.getStoreByHost(host()),
      api.getMenu(host()),
    ]);
    if (storeResult.status === 'fulfilled') {
      store.value = storeResult.value;
      menu.value = menuResult.status === 'fulfilled' ? menuResult.value : null;
      status.value = 'ready';
      return;
    }
    const notFound = storeResult.reason instanceof ApiError && storeResult.reason.status === 404;
    status.value = notFound ? 'not-found' : 'error';
  }

  /** Só o cardápio. Quem chama trata o erro; o cardápio atual continua valendo. */
  async function reloadMenu() {
    menu.value = await api.getMenu(host());
  }

  /** Só a loja (o estado de aberta muda sozinho). Se falhar, mantém o que já tem. */
  async function reloadStore() {
    try {
      store.value = await api.getStoreByHost(host());
    } catch {
      // A próxima recarga tenta de novo.
    }
  }

  return {
    store,
    menu,
    status,
    load,
    reloadMenu,
    reloadStore,
  };
});

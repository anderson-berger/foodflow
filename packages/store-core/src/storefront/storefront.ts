// Loja e cardápio, carregados uma vez e usados por todas as telas.
import { ApiError, createApiClient } from '@foodflow/api-client';
import type {
  PublicMenu,
  PublicPizzaCatalog,
  PublicProductCatalog,
  PublicStore,
} from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

export type StorefrontStatus = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

export const useStorefrontStore = defineStore('storefront', () => {
  const api = createApiClient();
  const store = shallowRef<PublicStore | null>(null);
  const catalog = shallowRef<PublicPizzaCatalog | null>(null);
  const products = shallowRef<PublicProductCatalog | null>(null);
  // O cardápio novo (spec 013). Nesta fase as telas ainda leem o antigo: falhar aqui não derruba a loja.
  const menu = shallowRef<PublicMenu | null>(null);
  const status = shallowRef<StorefrontStatus>('idle');

  // hostname, e nunca host: o endereço da loja é gravado sem porta (spec 000, 10.7).
  const host = () => location.hostname;

  async function load() {
    if (status.value === 'ready') return;
    status.value = 'loading';
    // allSettled: um 404 vale mesmo que a outra chamada falhe antes por outro motivo.
    const results = await Promise.allSettled([
      api.getStoreByHost(host()),
      api.getPizzaCatalog(host()),
      api.getProductCatalog(host()),
      api.getMenu(host()),
    ]);
    const [storeResult, catalogResult, productsResult, menuResult] = results;
    if (
      storeResult.status === 'fulfilled' &&
      catalogResult.status === 'fulfilled' &&
      productsResult.status === 'fulfilled'
    ) {
      store.value = storeResult.value;
      catalog.value = catalogResult.value;
      products.value = productsResult.value;
      menu.value = menuResult.status === 'fulfilled' ? menuResult.value : null;
      status.value = 'ready';
      return;
    }
    const notFound = results
      .slice(0, 3)
      .some(
        (result) =>
          result.status === 'rejected' &&
          result.reason instanceof ApiError &&
          result.reason.status === 404,
      );
    status.value = notFound ? 'not-found' : 'error';
  }

  /** Só o cardápio. Quem chama trata o erro; o cardápio atual continua valendo. */
  async function reloadCatalog() {
    catalog.value = await api.getPizzaCatalog(host());
  }

  /** Só os produtos, como o reloadCatalog. */
  async function reloadProducts() {
    products.value = await api.getProductCatalog(host());
  }

  /** Só o cardápio novo, como o reloadProducts. */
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
    catalog,
    products,
    menu,
    status,
    load,
    reloadCatalog,
    reloadProducts,
    reloadMenu,
    reloadStore,
  };
});

// O "Acompanhar pedido #N" da página da loja (spec 006, 10.3): só o pedido mais novo do
// aparelho, com menos de 24 h, e uma consulta por abertura.
import { ApiError, createApiClient } from '@foodflow/api-client';
import { shallowRef } from 'vue';
import { forgetOrder, loadOrders } from '../checkout/orders-storage.js';
import { isOpen } from './order-status.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function useOpenOrder() {
  const api = createApiClient();
  const open = shallowRef<{ token: string; number: number } | null>(null);

  async function load() {
    open.value = null;
    const [latest] = loadOrders();
    if (!latest || Date.now() - Date.parse(latest.createdAt) >= DAY_MS) return;
    try {
      const order = await api.getPublicOrder(location.hostname, latest.token);
      if (isOpen(order.status)) open.value = { token: latest.token, number: latest.number };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) forgetOrder(latest.token);
      // Falha de rede: sem atalho e sem mensagem.
    }
  }

  return { open, load };
}

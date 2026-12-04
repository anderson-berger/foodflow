// Chamadas de status e pagamento do detalhe do pedido (spec 006, 11.1). Conflito como no useAvailability.
import { ApiError } from '@foodflow/api-client';
import type { OrderStatus, StaffOrder } from '@foodflow/contracts';
import { ref } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';

export const CONFLICT_MESSAGE =
  'Outra pessoa mudou este pedido. Ele foi recarregado: confira e tente de novo.';
export const GONE_MESSAGE = 'Este pedido não está mais disponível.';

export function useOrderActions(upsert: (order: StaffOrder) => void) {
  const busy = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);

  async function reload(order: StaffOrder) {
    try {
      upsert(await api.getStaffOrder(order.id));
      notice.value = CONFLICT_MESSAGE;
    } catch (err) {
      error.value = errorMessage(err);
    }
  }

  async function handleError(order: StaffOrder, err: unknown) {
    if (err instanceof ApiError) {
      if (err.code === 'version_conflict' || err.code === 'order_transition_invalid') {
        await reload(order);
        return;
      }
      if (err.status === 404) {
        error.value = GONE_MESSAGE;
        return;
      }
    }
    error.value = errorMessage(err);
  }

  /** O único caminho de gravação. true: gravou. */
  async function run(order: StaffOrder, call: () => Promise<StaffOrder>): Promise<boolean> {
    if (busy.value) return false;
    busy.value = true;
    error.value = null;
    notice.value = null;
    try {
      upsert(await call());
      return true;
    } catch (err) {
      await handleError(order, err);
      return false;
    } finally {
      busy.value = false;
    }
  }

  const setStatus = (order: StaffOrder, to: OrderStatus, reason?: string) =>
    run(order, () => api.setOrderStatus(order.id, { version: order.version, to, reason }));

  const setPayment = (order: StaffOrder, paid: boolean) =>
    run(order, () => api.setOrderPayment(order.id, { version: order.version, paid }));

  return { busy, error, notice, setStatus, setPayment };
}

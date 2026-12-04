// /api/staff: painel de pedidos (spec 006, seção 9.3).
import {
  StaffOrder,
  StaffOrderList,
  type SetOrderStatusInput,
  type SetPaymentStatusInput,
} from '@foodflow/contracts';
import type { Request } from './http.js';

const orderPath = (orderId: string) => `/staff/orders/${encodeURIComponent(orderId)}`;

export function ordersStaffApi(request: Request) {
  return {
    /** Sem updatedSince: a lista inteira. Com ele: só o que mudou depois (decisão 108). */
    listStaffOrders: (unitId: string, updatedSince?: string) => {
      const query = updatedSince ? `?${new URLSearchParams({ updatedSince })}` : '';
      return request(`/staff/units/${encodeURIComponent(unitId)}/orders${query}`, StaffOrderList);
    },

    getStaffOrder: (orderId: string) => request(orderPath(orderId), StaffOrder),

    setOrderStatus: (orderId: string, input: SetOrderStatusInput) =>
      request(`${orderPath(orderId)}/status`, StaffOrder, { method: 'POST', body: input }),

    setOrderPayment: (orderId: string, input: SetPaymentStatusInput) =>
      request(`${orderPath(orderId)}/payment`, StaffOrder, { method: 'POST', body: input }),
  };
}

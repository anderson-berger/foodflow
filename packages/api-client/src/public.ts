// /api/public/* (spec 000, 10.3; spec 001, 6.1).
import type { z } from 'zod';
import {
  CheckCouponInput,
  DeliveryAreaResult,
  MenuQuote,
  PlaceOrderInput,
  PlaceOrderResult,
  PublicCoupon,
  PublicMenu,
  PublicOrder,
  PublicStore,
  type DeliveryAreaQuery,
  type MenuItemInput,
} from '@foodflow/contracts';
import type { Request } from './http.js';

const storePath = (host: string) => `/public/stores/by-host/${encodeURIComponent(host)}`;

export function publicApi(request: Request) {
  return {
    /** O host vai sem porta: em um front, location.hostname (10.7). Vale para as três. */
    getStoreByHost: (host: string) => request(storePath(host), PublicStore),

    getMenu: (host: string) => request(`${storePath(host)}/menu`, PublicMenu),

    quoteMenuItem: (host: string, input: MenuItemInput) =>
      request(`${storePath(host)}/menu/quote`, MenuQuote, { method: 'POST', body: input }),

    /** 201 e 200 (repetição pela idempotência) têm o mesmo corpo. */
    placeOrder: (host: string, input: z.input<typeof PlaceOrderInput>) =>
      request(`${storePath(host)}/orders`, PlaceOrderResult, { method: 'POST', body: input }),

    /** 200 com o cupom, ou ApiError 422 com o motivo (4.1). */
    checkCoupon: (host: string, input: z.input<typeof CheckCouponInput>) =>
      request(`${storePath(host)}/coupons/check`, PublicCoupon, { method: 'POST', body: input }),

    /** O bairro pelo ponto do endereço: `match`, `outside` ou `unknown` (spec 030). */
    deliveryArea: (host: string, query: DeliveryAreaQuery) =>
      request(
        `${storePath(host)}/delivery-area?${new URLSearchParams({ ...query })}`,
        DeliveryAreaResult,
      ),

    /** O token vai no header, não na URL (decisão 116). */
    getPublicOrder: (host: string, token: string) =>
      request(`${storePath(host)}/orders/track`, PublicOrder, {
        headers: { 'x-order-token': token },
      }),
  };
}

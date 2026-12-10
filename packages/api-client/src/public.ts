// /api/public/* (spec 000, 10.3; spec 001, 6.1).
import type { z } from 'zod';
import {
  CheckCouponInput,
  MenuQuote,
  PizzaQuote,
  PlaceOrderInput,
  PlaceOrderResult,
  ProductQuote,
  PublicCoupon,
  PublicMenu,
  PublicOrder,
  PublicPizzaCatalog,
  PublicProductCatalog,
  PublicStore,
  type MenuItemInput,
  type PizzaItemInput,
  type ProductItemInput,
} from '@foodflow/contracts';
import type { Request } from './http.js';

const storePath = (host: string) => `/public/stores/by-host/${encodeURIComponent(host)}`;

export function publicApi(request: Request) {
  return {
    /** O host vai sem porta: em um front, location.hostname (10.7). Vale para as três. */
    getStoreByHost: (host: string) => request(storePath(host), PublicStore),

    getPizzaCatalog: (host: string) =>
      request(`${storePath(host)}/pizza/catalog`, PublicPizzaCatalog),

    quotePizza: (host: string, input: PizzaItemInput) =>
      request(`${storePath(host)}/pizza/quote`, PizzaQuote, { method: 'POST', body: input }),

    getProductCatalog: (host: string) =>
      request(`${storePath(host)}/products/catalog`, PublicProductCatalog),

    quoteProduct: (host: string, input: ProductItemInput) =>
      request(`${storePath(host)}/products/quote`, ProductQuote, { method: 'POST', body: input }),

    getMenu: (host: string) => request(`${storePath(host)}/menu`, PublicMenu),

    quoteMenuItem: (host: string, input: MenuItemInput) =>
      request(`${storePath(host)}/menu/quote`, MenuQuote, { method: 'POST', body: input }),

    /** 201 e 200 (repetição pela idempotência) têm o mesmo corpo. */
    placeOrder: (host: string, input: z.input<typeof PlaceOrderInput>) =>
      request(`${storePath(host)}/orders`, PlaceOrderResult, { method: 'POST', body: input }),

    /** 200 com o cupom, ou ApiError 422 com o motivo (4.1). */
    checkCoupon: (host: string, input: z.input<typeof CheckCouponInput>) =>
      request(`${storePath(host)}/coupons/check`, PublicCoupon, { method: 'POST', body: input }),

    /** O token vai no header, não na URL (decisão 116). */
    getPublicOrder: (host: string, token: string) =>
      request(`${storePath(host)}/orders/track`, PublicOrder, {
        headers: { 'x-order-token': token },
      }),
  };
}

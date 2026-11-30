// /api/public/* (spec 000, 10.3; spec 001, 6.1).
import {
  PizzaQuote,
  PublicPizzaCatalog,
  PublicStore,
  type PizzaItemInput,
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
  };
}

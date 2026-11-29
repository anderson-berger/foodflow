// /api/public/* (spec 000, 10.3).
import { PublicStore } from '@foodflow/contracts';
import type { Request } from './http.js';

export function publicApi(request: Request) {
  return {
    /** O host vai sem porta: em um front, location.hostname (10.7). */
    getStoreByHost: (host: string) =>
      request(`/public/stores/by-host/${encodeURIComponent(host)}`, PublicStore),
  };
}

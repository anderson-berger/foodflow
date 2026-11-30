// Cliente HTTP tipado dos fronts: uma função por endpoint, sempre na mesma origem, em /api.
import { authApi } from './auth.js';
import { createRequest, type Fetch } from './http.js';
import { publicApi } from './public.js';
import { unitsApi } from './units.js';

export { ApiError, toApiError, type ApiErrorCode } from './errors.js';
export type { Fetch } from './http.js';
export type { NewUnit } from './units.js';

export interface ApiClientOptions {
  /** Só para testes. */
  fetch?: Fetch;
}

export function createApiClient(options: ApiClientOptions = {}) {
  // O fetch do navegador falha se for chamado fora do window: por isso a função em volta.
  const request = createRequest(options.fetch ?? ((input, init) => globalThis.fetch(input, init)));
  return { ...authApi(request), ...unitsApi(request), ...publicApi(request) };
}

export type ApiClient = ReturnType<typeof createApiClient>;

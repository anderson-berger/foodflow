// A única chamada de fetch dos fronts (spec 000, seção 12).
import type { z } from 'zod';
import { ApiError, toApiError } from './errors.js';

export type Fetch = typeof fetch;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Ignorado no GET. Nos demais métodos, sem ele vai `{}`. */
  body?: unknown;
  /** Somados aos que o `request` já monta, no GET também. */
  headers?: Record<string, string>;
}

/** Faz a chamada e devolve a resposta já validada pelo schema; um 204 vale undefined. */
export type Request = <S extends z.ZodType>(
  path: string,
  schema: S,
  options?: RequestOptions,
) => Promise<z.output<S>>;

const readJson = (response: Response): Promise<unknown> =>
  response.json().catch(() => undefined) as Promise<unknown>;

/** Falha de rede (sem resposta nenhuma) sai como o próprio erro do fetch, e não como ApiError. */
export function createRequest(fetchImpl: Fetch): Request {
  return async (path, schema, { method = 'GET', body, headers } = {}) => {
    const response = await fetchImpl(`/api${path}`, {
      method,
      credentials: 'same-origin',
      // O originGuard recusa escrita sem Content-Type JSON, mesmo sem dados (7.2).
      ...(method === 'GET'
        ? headers
          ? { headers }
          : {}
        : {
            headers: { 'content-type': 'application/json', ...headers },
            body: JSON.stringify(body ?? {}),
          }),
    });
    if (!response.ok) throw toApiError(response.status, await readJson(response));

    const data = response.status === 204 ? undefined : await readJson(response);
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      console.error(`Resposta fora do contrato: ${method} /api${path}`, parsed.error);
      throw new ApiError({
        status: response.status,
        code: 'invalid_response',
        message: 'Resposta inesperada do servidor',
      });
    }
    return parsed.data;
  };
}

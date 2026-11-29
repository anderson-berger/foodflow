import { createApiClient, type Fetch } from '../src/index.js';

export interface Call {
  url: string;
  init: RequestInit;
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

export const noContent = () => new Response(null, { status: 204 });

export const apiError = (status: number, code: string, details?: unknown) =>
  json({ error: { code, message: `mensagem de ${code}`, details }, requestId: 'req-1' }, status);

/** Cliente com um fetch falso que devolve `response` e guarda as chamadas. */
export function clientReturning(response: () => Response) {
  const calls: Call[] = [];
  const fetch: Fetch = (input, init) => {
    calls.push({ url: input as string, init: init ?? {} });
    return Promise.resolve(response());
  };
  return { api: createApiClient({ fetch }), calls };
}

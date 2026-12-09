// O que fazer quando uma chamada descobre que a sessão acabou no servidor.
import { ApiError, type ApiClient } from '@foodflow/api-client';
import type { Router } from 'vue-router';
import type { useSessionStore } from '../stores/session';

/** Avisa `onError` de todo ApiError; quem chamou continua recebendo o erro. */
export function observeApiErrors(client: ApiClient, onError: (error: ApiError) => void): ApiClient {
  const observed = Object.entries(client).map(([name, fn]) => {
    const call = fn as (...args: unknown[]) => Promise<unknown>;
    return [
      name,
      async (...args: unknown[]) => {
        try {
          return await call(...args);
        } catch (error) {
          if (error instanceof ApiError) onError(error);
          throw error;
        }
      },
    ];
  });
  return Object.fromEntries(observed) as ApiClient;
}

export function createSessionErrorHandler(
  session: ReturnType<typeof useSessionStore>,
  router: Pick<Router, 'push'>,
) {
  return (error: ApiError): void => {
    // invalid_credentials também é 401, mas é só um login errado.
    if (error.status !== 401 || error.code === 'invalid_credentials') return;
    // Sem sessão no store, quem decide para onde ir é o guard.
    if (!session.operator) return;
    session.clear();
    void router.push({ path: '/login', query: { aviso: 'sessao-expirada' } });
  };
}

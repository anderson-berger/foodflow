// O que fazer quando uma chamada descobre que a sessão mudou no servidor.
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
    if (error.status === 401 && error.code !== 'invalid_credentials') {
      // Sem sessão no store, quem decide para onde ir é o guard.
      if (!session.me) return;
      session.clear();
      void router.push({ path: '/login', query: { aviso: 'sessao-expirada' } });
    } else if (error.code === 'tenant_not_selected' && session.me?.activeTenant) {
      // A empresa ativa deixou de valer (ex.: acesso desativado): volta para a escolha.
      session.load().then(
        () => router.push('/empresa'),
        // Sem o /me, a tela fica como está e mostra o erro da própria chamada.
        () => undefined,
      );
    }
  };
}

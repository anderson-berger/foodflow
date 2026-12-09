// Guards de rota (spec 000, 10.6): sem sessão → /login; sem empresa → /empresa.
// São conforto de navegação; quem protege os dados é a API.
import type { Permission } from '@foodflow/contracts';
import type { RouteLocationNormalized } from 'vue-router';
import type { useSessionStore } from '../stores/session';

declare module 'vue-router' {
  interface RouteMeta {
    /** Sem ela, a rota volta para o Início. */
    permission?: Permission;
    /** Abre sem sessão e sem consultar a API (ex.: definir senha). */
    public?: boolean;
  }
}

type Session = ReturnType<typeof useSessionStore>;
type Target = Pick<RouteLocationNormalized, 'path' | 'meta'>;

export function createSessionGuard(session: Session) {
  return async ({ path, meta }: Target): Promise<true | string> => {
    if (meta.public) return true;
    try {
      await session.ensureLoaded();
    } catch {
      // Sem saber se há sessão: o login mostra o erro, e a próxima navegação tenta de novo.
      return path === '/login' ? true : '/login';
    }

    const { me } = session;
    if (!me) return path === '/login' ? true : '/login';
    if (!me.activeTenant) return path === '/empresa' ? true : '/empresa';
    if (path === '/login') return '/inicio';
    // A escolha só aparece para quem tem mais de uma empresa.
    if (path === '/empresa' && session.memberships.length <= 1) return '/inicio';
    if (meta.permission && !session.can(meta.permission)) return '/inicio';
    return true;
  };
}

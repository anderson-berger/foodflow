// Guards de rota: sem sessão → /login; com sessão, /login → /restaurantes.
// São conforto de navegação; quem protege os dados é a API.
import type { RouteLocationNormalized } from 'vue-router';
import type { useSessionStore } from '../stores/session';

type Session = ReturnType<typeof useSessionStore>;
type Target = Pick<RouteLocationNormalized, 'path'>;

export function createSessionGuard(session: Session) {
  return async ({ path }: Target): Promise<true | string> => {
    try {
      await session.ensureLoaded();
    } catch {
      // Sem saber se há sessão: o login mostra o erro, e a próxima navegação tenta de novo.
      return path === '/login' ? true : '/login';
    }
    if (!session.operator) return path === '/login' ? true : '/login';
    return path === '/login' ? '/restaurantes' : true;
  };
}

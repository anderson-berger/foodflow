import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionGuard } from '../router/guards';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { apiError, OPERATOR } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
});

function guardFor(signedIn: boolean) {
  if (signedIn) api.platformMe.mockResolvedValue({ account: OPERATOR });
  else api.platformMe.mockRejectedValue(apiError(401, 'unauthenticated'));
  const guard = createSessionGuard(useSessionStore());
  return (path: string) => guard({ path });
}

describe('sem sessão', () => {
  it.each(['/restaurantes', '/restaurantes/novo', '/restaurantes/abc'])(
    '%s vai ao /login',
    async (path) => {
      await expect(guardFor(false)(path)).resolves.toBe('/login');
    },
  );

  it('o próprio /login abre', async () => {
    await expect(guardFor(false)('/login')).resolves.toBe(true);
  });
});

describe('com sessão', () => {
  it('abre as telas, e o /login volta para a lista', async () => {
    const go = guardFor(true);

    await expect(go('/restaurantes')).resolves.toBe(true);
    await expect(go('/restaurantes/novo')).resolves.toBe(true);
    await expect(go('/login')).resolves.toBe('/restaurantes');
  });
});

describe('o /platform/me falha por outro motivo', () => {
  it('vai para o /login sem entrar em laço', async () => {
    api.platformMe.mockRejectedValue(new TypeError('sem rede'));
    const guard = createSessionGuard(useSessionStore());

    await expect(guard({ path: '/restaurantes' })).resolves.toBe('/login');
    await expect(guard({ path: '/login' })).resolves.toBe(true);
  });
});

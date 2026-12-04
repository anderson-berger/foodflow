// Erros de sessão vindos de qualquer chamada.
import type { ApiClient } from '@foodflow/api-client';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionErrorHandler, observeApiErrors } from '../boot/session-errors';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { apiError, meAs, meWithoutCompany } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
});

async function loggedIn() {
  api.me.mockResolvedValueOnce(meAs());
  const session = useSessionStore();
  await session.load();
  const push = vi.fn().mockResolvedValue(undefined);
  return { session, push, handle: createSessionErrorHandler(session, { push }) };
}

describe('401', () => {
  it('limpa a sessão e vai para /login', async () => {
    const { session, push, handle } = await loggedIn();

    handle(apiError(401, 'unauthenticated'));

    expect(session.me).toBeNull();
    expect(push).toHaveBeenCalledWith({ path: '/login', query: { aviso: 'sessao-expirada' } });
  });

  it('invalid_credentials não é sessão perdida', async () => {
    const { session, push, handle } = await loggedIn();

    handle(apiError(401, 'invalid_credentials'));

    expect(session.me).not.toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it('sem sessão no store, não navega: o guard decide', () => {
    const push = vi.fn();

    createSessionErrorHandler(useSessionStore(), { push })(apiError(401, 'unauthenticated'));

    expect(push).not.toHaveBeenCalled();
  });
});

describe('tenant_not_selected com empresa ativa', () => {
  it('recarrega a sessão e vai para /empresa', async () => {
    const { session, push, handle } = await loggedIn();
    api.me.mockResolvedValue(meWithoutCompany());

    handle(apiError(403, 'tenant_not_selected'));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/empresa'));
    expect(session.me?.activeTenant).toBeNull();
  });

  it('outros erros não mexem na sessão', async () => {
    const { push, handle } = await loggedIn();

    handle(apiError(403, 'forbidden'));
    handle(apiError(409, 'version_conflict'));

    expect(push).not.toHaveBeenCalled();
    expect(api.me).toHaveBeenCalledTimes(1);
  });
});

describe('observeApiErrors', () => {
  it('avisa o ApiError e o entrega a quem chamou; sucesso e falha de rede passam direto', async () => {
    const failure = apiError(401, 'unauthenticated');
    const onError = vi.fn();
    const client = observeApiErrors(
      {
        me: () => Promise.reject(failure),
        getUnit: (id: string) => Promise.resolve(id),
        logout: () => Promise.reject(new TypeError('sem rede')),
      } as unknown as ApiClient,
      onError,
    );

    await expect(client.me()).rejects.toBe(failure);
    await expect(client.getUnit('unit-1')).resolves.toBe('unit-1');
    await expect(client.logout()).rejects.toThrow('sem rede');
    expect(onError.mock.calls).toEqual([[failure]]);
  });
});

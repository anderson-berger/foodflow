// Store de sessão.
import { PERMISSIONS, ROLE_PERMISSIONS } from '@foodflow/contracts';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { apiError, meAs, meWithoutCompany } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
});

describe('can()', () => {
  it('reflete as permissions do /me, e não o papel', async () => {
    // Papel de dono com uma permissão só: o que vale é a lista.
    api.me.mockResolvedValue(meAs('owner', { permissions: ['units.read'] }));
    const session = useSessionStore();
    await session.load();

    expect(PERMISSIONS.filter(session.can)).toEqual(['units.read']);
  });

  it.each(['manager', 'attendant', 'courier'] as const)('como %s', async (role) => {
    api.me.mockResolvedValue(meAs(role));
    const session = useSessionStore();
    await session.load();

    expect(PERMISSIONS.filter(session.can)).toEqual(ROLE_PERMISSIONS[role]);
  });

  it('sem sessão, nada é permitido', () => {
    expect(PERMISSIONS.filter(useSessionStore().can)).toEqual([]);
  });
});

describe('load()', () => {
  it('401 → sem sessão, e a resposta fica guardada', async () => {
    api.me.mockRejectedValue(apiError(401, 'unauthenticated'));
    const session = useSessionStore();

    await session.ensureLoaded();
    await session.ensureLoaded();

    expect(session.me).toBeNull();
    expect(session.loaded).toBe(true);
    expect(api.me).toHaveBeenCalledTimes(1);
  });

  it('outro erro é lançado, e a próxima tentativa consulta de novo', async () => {
    api.me.mockRejectedValueOnce(new TypeError('sem rede')).mockResolvedValue(meAs());
    const session = useSessionStore();

    await expect(session.ensureLoaded()).rejects.toThrow('sem rede');
    expect(session.loaded).toBe(false);

    await session.ensureLoaded();
    expect(session.me).toEqual(meAs());
  });
});

describe('login() e selectTenant()', () => {
  it('recarregam o /me depois da chamada', async () => {
    api.me.mockResolvedValueOnce(meWithoutCompany()).mockResolvedValue(meAs());
    const session = useSessionStore();

    await session.login({ email: 'a@b.test', password: 'x' });
    expect(session.me?.activeTenant).toBeNull();
    expect(session.memberships).toHaveLength(2);

    await session.selectTenant('tenant-1');
    expect(api.selectTenant).toHaveBeenCalledWith({ tenantId: 'tenant-1' });
    expect(session.me?.activeTenant?.name).toBe('Forno Alto');
  });
});

describe('logout()', () => {
  it('limpa tudo', async () => {
    api.me.mockResolvedValue(meAs());
    const session = useSessionStore();
    await session.load();

    await session.logout();

    expect(api.logout).toHaveBeenCalledOnce();
    expect(session.me).toBeNull();
    expect(session.memberships).toEqual([]);
    expect(PERMISSIONS.filter(session.can)).toEqual([]);
    // Continua "sabido": o guard não precisa perguntar de novo.
    expect(session.loaded).toBe(true);
  });

  it('se a API não confirmar, a sessão continua e o erro aparece', async () => {
    api.me.mockResolvedValue(meAs());
    api.logout.mockRejectedValue(new TypeError('sem rede'));
    const session = useSessionStore();
    await session.load();

    await expect(session.logout()).rejects.toThrow('sem rede');

    expect(session.me).toEqual(meAs());
  });
});

// Guards de rota.
import type { MeResult } from '@foodflow/contracts';
import type { RouteRecordRaw } from 'vue-router';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionGuard } from '../router/guards';
import { routes } from '../router/routes';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { apiError, meAs, meWithoutCompany, twoCompanies } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
});

function guardFor(me: MeResult | null) {
  if (me) api.me.mockResolvedValue(me);
  else api.me.mockRejectedValue(apiError(401, 'unauthenticated'));
  const guard = createSessionGuard(useSessionStore());
  return (path: string, meta = {}) => guard({ path, meta });
}

describe('sem sessão → /login', () => {
  it.each(['/unidades', '/unidades/nova', '/empresa'])('%s', async (path) => {
    await expect(guardFor(null)(path)).resolves.toBe('/login');
  });

  it('o próprio /login abre', async () => {
    await expect(guardFor(null)('/login')).resolves.toBe(true);
  });
});

describe('rota pública', () => {
  it('abre sem sessão e sem chamar a API', async () => {
    await expect(guardFor(null)('/definir-senha', { public: true })).resolves.toBe(true);
    expect(api.me).not.toHaveBeenCalled();
  });
});

describe('sem empresa → /empresa', () => {
  it.each(['/unidades', '/unidades/nova', '/login'])('%s', async (path) => {
    await expect(guardFor(meWithoutCompany())(path)).resolves.toBe('/empresa');
  });

  it('o próprio /empresa abre', async () => {
    await expect(guardFor(meWithoutCompany())('/empresa')).resolves.toBe(true);
  });
});

describe('com sessão e empresa', () => {
  it('abre a lista, e o /login volta para ela', async () => {
    const go = guardFor(meAs());

    await expect(go('/unidades')).resolves.toBe(true);
    await expect(go('/login')).resolves.toBe('/inicio');
  });

  it('/empresa só com mais de uma empresa', async () => {
    await expect(guardFor(meAs())('/empresa')).resolves.toBe('/inicio');
    setActivePinia(createPinia());
    const several = guardFor(meAs('owner', { memberships: twoCompanies }));
    await expect(several('/empresa')).resolves.toBe(true);
  });

  it('rota que pede uma permissão que falta volta para a lista', async () => {
    const go = guardFor(meAs('attendant'));

    await expect(go('/unidades/nova', { permission: 'units.create' })).resolves.toBe('/inicio');
    await expect(go('/unidades/1', { permission: 'units.update' })).resolves.toBe('/inicio');
    await expect(go('/unidades', {})).resolves.toBe(true);
  });
});

describe('o /me falha por outro motivo', () => {
  it('vai para o /login sem entrar em laço', async () => {
    api.me.mockRejectedValue(new TypeError('sem rede'));
    const guard = createSessionGuard(useSessionStore());

    await expect(guard({ path: '/unidades', meta: {} })).resolves.toBe('/login');
    await expect(guard({ path: '/login', meta: {} })).resolves.toBe(true);
  });
});

describe('tabela de rotas', () => {
  it('as telas da loja pedem permissão; as de Unidades são redirecionamentos, sem permissão', () => {
    const flatten = (list: RouteRecordRaw[]): RouteRecordRaw[] =>
      list.flatMap((route) => [route, ...flatten(route.children ?? [])]);
    const children = flatten(routes.flatMap((route) => route.children ?? []));
    const permissions = Object.fromEntries(
      children.map((route) => [route.path, route.meta?.permission]),
    );

    expect(permissions).toMatchObject({
      'loja/unidades': undefined,
      'loja/unidades/nova': undefined,
      'loja/unidades/:id': undefined,
      'loja/dados': 'units.update',
      'loja/horarios': 'units.update',
      'loja/entrega': 'units.update',
      'loja/pagamento': 'units.update',
      'loja/aparencia': 'catalog.read',
      cupons: 'coupons.manage',
    });
  });
});

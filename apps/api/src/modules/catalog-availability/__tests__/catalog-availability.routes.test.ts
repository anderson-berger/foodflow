// HTTP do esgotado e das configurações (spec 004, 9.3; tarefa 004/T06b: B8 e R1; spec 000, seção 15: Z2).
import { ROLE_PERMISSIONS, ROLES, type Permission } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { availabilitySetup, menuIds } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

interface Endpoint {
  method: 'GET' | 'PUT';
  path: string;
  /** A permissão da tabela de rotas; a matriz esperada sai dela e de ROLE_PERMISSIONS. */
  permission: Permission;
  body?: (ids: Awaited<ReturnType<typeof menuIds>>) => unknown;
}

const ENDPOINTS: Endpoint[] = [
  {
    method: 'PUT',
    path: '/staff/catalog/availability',
    permission: 'catalog.toggle_availability',
    body: (ids) => ({ target: 'menu_product', id: ids.menu_product, soldOut: true }),
  },
  { method: 'GET', path: '/staff/catalog/settings', permission: 'catalog.read' },
  {
    method: 'PUT',
    path: '/staff/catalog/settings',
    permission: 'catalog.manage',
    body: () => ({ version: 0, soldOutMode: 'manual' }),
  },
];

describe('B8. matriz papel × rota', () => {
  it('a matriz cobre todas as rotas de /staff/catalog', () => {
    authApp();
    const registered = registeredRoutes
      .filter((r) => r.path.startsWith('/staff/catalog'))
      .map((r) => `${r.method.toUpperCase()} ${r.path}`);
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
  });

  it.each(ROLES)('%s', async (role) => {
    const { send, tenantId } = await availabilitySetup(role);
    const ids = await menuIds(tenantId);

    for (const { method, path, permission, body } of ENDPOINTS) {
      const res = await send(method, path, body?.(ids));
      const allowed = ROLE_PERMISSIONS[role].includes(permission);
      const endpoint = `${method} ${path}`;
      expect({ endpoint, status: res.status }).toEqual({ endpoint, status: allowed ? 200 : 403 });
    }
  });

  it('owner, manager e support mudam o modo; os quatro mais o support esgotam', () => {
    const can = (permission: Permission) =>
      ROLES.filter((role) => ROLE_PERMISSIONS[role].includes(permission));
    expect(can('catalog.manage')).toEqual(['owner', 'manager', 'support']);
    expect(can('catalog.toggle_availability')).toEqual([
      'owner',
      'manager',
      'attendant',
      'kitchen',
      'support',
    ]);
  });
});

describe('R1. sem cookie', () => {
  it('as três rotas respondem 401', async () => {
    const app = authApp();
    for (const { method, path } of ENDPOINTS) {
      const res = await app.request(path, {
        method,
        ...(method === 'PUT' ? { body: {} } : {}),
      });
      expect({ path, status: res.status }).toEqual({ path, status: 401 });
    }
  });
});

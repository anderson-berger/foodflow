// P10 (V9): matriz papel × rota da aparência.
import { ROLE_PERMISSIONS, ROLES, type Permission } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { useWorkerQueue, workerClock } from '../../../platform/outbox/__tests__/helpers.js';
import { DEFAULT_THEME } from '@foodflow/contracts';
import { appearanceSetup, type AppearanceSetup } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });
useWorkerQueue();

interface Endpoint {
  method: 'GET' | 'PUT' | 'DELETE';
  path: string;
  permission: Permission;
  body?: (s: AppearanceSetup) => unknown;
}

const ENDPOINTS: Endpoint[] = [
  { method: 'GET', path: '/staff/appearance', permission: 'catalog.read' },
  {
    method: 'PUT',
    path: '/staff/appearance/theme',
    permission: 'catalog.manage',
    body: () => ({ ...DEFAULT_THEME, version: 0 }),
  },
  {
    method: 'PUT',
    path: '/staff/appearance/logo',
    permission: 'catalog.manage',
    body: (s) => ({ key: s.stage('logo-512.webp') }),
  },
  {
    method: 'PUT',
    path: '/staff/appearance/cover',
    permission: 'catalog.manage',
    body: (s) => ({ key: s.stage('cover-1600.jpg') }),
  },
  { method: 'DELETE', path: '/staff/appearance/logo', permission: 'catalog.manage' },
  { method: 'DELETE', path: '/staff/appearance/cover', permission: 'catalog.manage' },
];

describe('P10 (V9). matriz papel × rota', () => {
  it('a matriz cobre todas as rotas de /staff/appearance', () => {
    authApp();
    const registered = registeredRoutes
      .filter((r) => r.path.startsWith('/staff/appearance'))
      .map((r) => `${r.method.toUpperCase()} ${r.path}`);
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
  });

  it.each(ROLES)('%s', async (role) => {
    const s = await appearanceSetup(workerClock(), role);
    for (const { method, path, permission, body } of ENDPOINTS) {
      const res = await s.send(method, path, body?.(s));
      const allowed = ROLE_PERMISSIONS[role].includes(permission);
      const endpoint = `${method} ${path}`;
      expect({ endpoint, status: res.status }).toEqual({ endpoint, status: allowed ? 200 : 403 });
    }
  });

  it('quem não tem catalog.manage existe na matriz (o teste não é vazio)', () => {
    expect(ROLES.some((r) => !ROLE_PERMISSIONS[r].includes('catalog.manage'))).toBe(true);
  });
});

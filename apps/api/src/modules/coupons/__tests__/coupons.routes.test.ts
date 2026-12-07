// A10 (V13): matriz papel × rota do cadastro de cupons.
import { ROLE_PERMISSIONS, ROLES, type Permission } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { couponBody, couponsSetup, insertCoupon } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const PERMISSION: Permission = 'coupons.manage';

interface Endpoint {
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  success: number;
  body?: unknown;
  /** Usa o cupom do papel, criado antes. */
  onCoupon?: true;
}

const ENDPOINTS: Endpoint[] = [
  { method: 'GET', path: '/staff/coupons', success: 200 },
  { method: 'POST', path: '/staff/coupons', success: 201, body: couponBody({ code: 'NOVO10' }) },
  {
    method: 'PATCH',
    path: '/staff/coupons/:couponId',
    success: 200,
    body: { version: 1, active: false },
    onCoupon: true,
  },
  {
    method: 'POST',
    path: '/staff/coupons/:couponId/archive',
    success: 204,
    body: { version: 1 },
    onCoupon: true,
  },
];

let nextCode = 100;

describe('A10 (V13). matriz papel × rota', () => {
  it('a matriz cobre todas as rotas de /staff/coupons', () => {
    authApp();
    const registered = registeredRoutes
      .filter((r) => r.path.startsWith('/staff/coupons'))
      .map((r) => `${r.method.toUpperCase()} ${r.path}`);
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
  });

  it.each(ROLES)('%s', async (role) => {
    const s = await couponsSetup(undefined, role);
    const allowed = ROLE_PERMISSIONS[role].includes(PERMISSION);
    for (const { method, path, success, body, onCoupon } of ENDPOINTS) {
      // Um cupom por rota: o PATCH de sucesso sobe a version e quebraria o archive.
      const couponId = onCoupon ? await insertCoupon(s.tenantId, { code: `C${nextCode++}XX` }) : '';
      const res = await s.send(method, path.replace(':couponId', couponId), body);
      const endpoint = `${method} ${path}`;
      expect({ endpoint, status: res.status }).toEqual({
        endpoint,
        status: allowed ? success : 403,
      });
    }
  });

  it('atendente, cozinha e entregador não têm coupons.manage', () => {
    for (const role of ['attendant', 'kitchen', 'courier'] as const) {
      expect(ROLE_PERMISSIONS[role]).not.toContain(PERMISSION);
    }
  });
});

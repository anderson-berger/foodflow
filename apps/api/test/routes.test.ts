// Z1 (spec 000, seção 15): toda rota declara permission ou public.
import { describe, expect, it } from 'vitest';
import { registeredRoutes } from '../src/platform/http/route.js';
import { createTestApp } from './http.js';

const key = (method: string, path: string) => `${method.toUpperCase()} ${path}`;

// Os caminhos que recebem middleware (spec 000, 7.5). app.use e app.all aparecem como ALL.
const MIDDLEWARE_PATHS = [
  '/api/*',
  '/api/auth/*',
  '/api/auth/invite/*',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/auth/tenant',
  '/api/platform/*',
  '/api/public/stores/by-host/:host/coupons/check',
  '/api/public/stores/by-host/:host/orders',
  '/api/public/stores/by-host/:host/orders/track',
  '/api/staff/*',
];

describe('Z1. rotas registradas', () => {
  const { app } = createTestApp();

  it('toda rota tem permission, public ou platform, e só um dos três', () => {
    expect(registeredRoutes.length).toBeGreaterThan(0);
    for (const definition of registeredRoutes) {
      expect({
        route: key(definition.method, definition.path),
        declared:
          [
            definition.public === true,
            definition.permission !== undefined,
            definition.platform === true,
          ].filter(Boolean).length === 1,
      }).toMatchObject({ declared: true });
    }
  });

  it('toda rota do app passou pelo route()', () => {
    // Sem isto, um app.get direto ficaria fora do registro e da checagem acima.
    const registered = registeredRoutes.map((r) => key(r.method, `/api${r.path}`));
    const mounted = app.routes.filter((r) => r.method !== 'ALL').map((r) => key(r.method, r.path));
    expect([...new Set(mounted)].sort()).toEqual([...registered].sort());
  });

  it('não há app.all escondido entre os middlewares', () => {
    const paths = app.routes.filter((r) => r.method === 'ALL').map((r) => r.path);
    expect([...new Set(paths)].sort()).toEqual(MIDDLEWARE_PATHS);
  });
});

// Permissão por papel nas rotas (spec 000, seção 8; critérios da T07).
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, type Permission } from '@foodflow/contracts';
import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { captureLogger } from '../../../../test/http.js';
import { authApp, createMember, errorCode } from '../../auth/__tests__/helpers.js';
import type { AppEnv } from '../../http/context.js';
import { onError } from '../../http/errors.js';
import { registeredRoutes, route } from '../../http/route.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const probePath = (permission: Permission) => `/staff/_probe/${permission}`;

/** App com uma rota stub por permissão, além do GET /api/staff/_probe. */
function probeApp(handled: () => void = () => {}) {
  const app = authApp();
  const stubs = [
    ['/staff/_probe', 'units.read'] as const,
    ...PERMISSIONS.map((permission) => [probePath(permission), permission] as const),
  ];
  for (const [path, permission] of stubs) {
    route(app.app, { method: 'get', path, permission }, {}, (c) => c.json({ ok: true }));
  }
  route(
    app.app,
    { method: 'post', path: '/staff/_probe', permission: 'units.create' },
    { body: z.object({ name: z.string() }) },
    (c) => {
      handled();
      return c.json({ ok: true });
    },
  );
  return app;
}

async function expectError(res: Response, status: number, code: string) {
  expect({ status: res.status, code: await errorCode(res) }).toEqual({ status, code });
}

async function signInAs(app: ReturnType<typeof authApp>, role: (typeof ROLES)[number]) {
  const { account } = await createMember(role);
  return app.signIn(account.email);
}

describe('GET /api/staff/_probe (units.read)', () => {
  it('courier → 403 forbidden', async () => {
    const app = probeApp();
    const cookie = await signInAs(app, 'courier');
    await expectError(await app.request('/staff/_probe', { cookie }), 403, 'forbidden');
  });

  it('kitchen → 200', async () => {
    const app = probeApp();
    const cookie = await signInAs(app, 'kitchen');
    expect((await app.request('/staff/_probe', { cookie })).status).toBe(200);
  });

  it('sem sessão → 401', async () => {
    await expectError(await probeApp().request('/staff/_probe'), 401, 'unauthenticated');
  });

  it('sem empresa ativa → 403 tenant_not_selected', async () => {
    const app = probeApp();
    const { account } = await createMember('owner', 'owner');
    const cookie = await app.signIn(account.email);
    await expectError(await app.request('/staff/_probe', { cookie }), 403, 'tenant_not_selected');
  });
});

describe('matriz papel × permissão, conforme ROLE_PERMISSIONS', () => {
  it.each(ROLES)('%s', async (role) => {
    const app = probeApp();
    const cookie = await signInAs(app, role);

    for (const permission of PERMISSIONS) {
      const res = await app.request(`${probePath(permission)}`, { cookie });
      const allowed = ROLE_PERMISSIONS[role].includes(permission);
      expect({ permission, status: res.status }).toEqual({
        permission,
        status: allowed ? 200 : 403,
      });
    }
  });
});

describe('a permissão vem antes da validação e do handler', () => {
  it.each([{ name: 'válido' }, {}])('sem permissão, corpo %o → 403', async (body) => {
    const handled = vi.fn();
    const app = probeApp(handled);
    const cookie = await signInAs(app, 'manager');

    const res = await app.request('/staff/_probe', { method: 'POST', cookie, body });

    await expectError(res, 403, 'forbidden');
    expect(handled).not.toHaveBeenCalled();
  });

  it('sem AuthContext, nada passa', async () => {
    // Um app sem o tenantContext: a falha vira 500, e o handler não roda.
    const app = new Hono<AppEnv>();
    const { logger, lines } = captureLogger();
    app.use(async (c, next) => {
      c.set('logger', logger);
      await next();
    });
    app.onError(onError);
    const handled = vi.fn();
    route(app, { method: 'get', path: '/staff/_solta', permission: 'units.read' }, {}, (c) => {
      handled();
      return c.json({ ok: true });
    });

    const res = await app.request('/staff/_solta');

    await expectError(res, 500, 'internal_error');
    expect(handled).not.toHaveBeenCalled();
    expect(JSON.stringify(lines())).toContain('sem AuthContext');
  });
});

describe('montagem de rotas', () => {
  const mount = (definition: object) => () =>
    // O tipo já barra as combinações erradas; aqui se testa a checagem em tempo de execução.
    route(new Hono<AppEnv>(), definition as Parameters<typeof route>[1], {}, (c) => c.text('ok'));

  it.each(['/units', '/auth/units', '/public/units', '/staff', '/staffing/units', 'staff/units'])(
    'permission em %s lança erro e não entra no registro',
    (path) => {
      expect(mount({ method: 'get', path, permission: 'units.read' })).toThrow(
        'só existe sob /api/staff/',
      );
      expect(registeredRoutes.some((r) => r.path === path)).toBe(false);
    },
  );

  it.each([
    ['sem permission nem public', {}],
    ['com os dois', { public: true, permission: 'units.read' }],
  ])('%s lança erro', (_name, extra) => {
    expect(mount({ method: 'get', path: '/staff/errada', ...extra })).toThrow('só um dos dois');
  });
});

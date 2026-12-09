// As rotas de /api/auth/* (spec 000, 7.3). Os middlewares de cada uma ficam em app.ts (7.5).
import {
  AcceptInviteInput,
  InviteTokenInput,
  LoginInput,
  SelectTenantInput,
} from '@foodflow/contracts';
import type { Hono } from 'hono';
import type { AppEnv } from '../http/context.js';
import { AppError } from '../http/errors.js';
import { route } from '../http/route.js';
import { login, logout, me, selectTenant } from './auth.service.js';
import { clientIp } from './client-ip.js';
import { sessionCookie } from './cookie.js';
import { acceptInvite, checkInvite } from './invite.service.js';

export function registerAuthRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'post', path: '/auth/login', public: true },
    { body: LoginInput },
    async (c, { body }) => {
      // O originGuard já exigiu um Origin do mapa.
      const appName = c.get('config').allowedOrigins[c.req.header('origin') ?? ''];
      if (appName === undefined) throw new AppError('forbidden');
      const { token, result } = await login(body, {
        clock: c.get('clock'),
        app: appName,
        ip: clientIp(c),
        userAgent: c.req.header('user-agent') ?? null,
      });
      sessionCookie.write(c, token);
      return c.json(result);
    },
  );

  route(
    app,
    { method: 'post', path: '/auth/tenant', public: true },
    { body: SelectTenantInput },
    async (c, { body }) => {
      await selectTenant(c.get('session'), body.tenantId);
      return c.body(null, 204);
    },
  );

  route(
    app,
    { method: 'post', path: '/auth/invite/check', public: true },
    { body: InviteTokenInput },
    async (c, { body }) => c.json(await checkInvite(body, clientIp(c), c.get('clock'))),
  );

  // Não abre sessão nem grava cookie: o dono entra pelo login, com a senha nova.
  route(
    app,
    { method: 'post', path: '/auth/invite/accept', public: true },
    { body: AcceptInviteInput },
    async (c, { body }) => {
      await acceptInvite(body, clientIp(c), c.get('clock'));
      return c.body(null, 204);
    },
  );

  route(app, { method: 'get', path: '/auth/me', public: true }, {}, async (c) =>
    c.json(await me(c.get('session'))),
  );

  // Sem o middleware session: a rota lê o cookie por conta própria.
  route(app, { method: 'post', path: '/auth/logout', public: true }, {}, async (c) => {
    await logout(sessionCookie.read(c), c.get('clock'));
    sessionCookie.clear(c);
    return c.body(null, 204);
  });
}

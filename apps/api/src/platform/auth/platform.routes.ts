// As rotas de /api/platform/* (spec 010). Os middlewares ficam em app.ts.
import type { Hono } from 'hono';
import type { AppEnv } from '../http/context.js';
import { route } from '../http/route.js';

export function registerPlatformRoutes(app: Hono<AppEnv>): void {
  route(app, { method: 'get', path: '/platform/me', platform: true }, {}, (c) =>
    c.json({ account: c.get('session').account }),
  );
}

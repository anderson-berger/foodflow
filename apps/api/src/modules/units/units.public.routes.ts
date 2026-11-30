// Rotas de Unidades sem sessão, para a loja (spec 000, 10.3).
import { PublicHostParams } from '@foodflow/contracts';
import type { Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import { getPublicStore } from './units.service.js';

export function registerUnitsPublicRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/public/stores/by-host/:host', public: true },
    { params: PublicHostParams },
    async (c, { params }) => {
      const store = await getPublicStore(params.host);
      // Só na resposta certa: um erro não deve ficar em cache.
      c.header('cache-control', 'public, max-age=10');
      return c.json(store);
    },
  );
}

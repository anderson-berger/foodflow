// Rotas do cardápio sem sessão, para a loja (spec 013, seção 6).
import { MenuItemInput, PublicHostParams } from '@foodflow/contracts';
import type { Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import { getPublicMenu, quoteMenuItem } from './menu.public.service.js';

export function registerMenuPublicRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/public/stores/by-host/:host/menu', public: true },
    { params: PublicHostParams },
    async (c, { params }) => {
      const menu = await getPublicMenu(params.host);
      // Só na resposta certa: um erro não deve ficar em cache.
      c.header('cache-control', 'public, max-age=10');
      return c.json(menu);
    },
  );

  // Sem originGuard: a rota é anônima e não grava nada (decisão 60).
  route(
    app,
    { method: 'post', path: '/public/stores/by-host/:host/menu/quote', public: true },
    { params: PublicHostParams, body: MenuItemInput },
    async (c, { params, body }) => {
      c.header('cache-control', 'no-store');
      return c.json(await quoteMenuItem(params.host, body));
    },
  );
}

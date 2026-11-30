// Rotas do catálogo de pizza sem sessão, para a loja (spec 001, 6.1).
import { PizzaItemInput, PublicHostParams } from '@foodflow/contracts';
import type { Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import { getPublicCatalog, quote } from './pizza-catalog.service.js';

export function registerPizzaCatalogPublicRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/public/stores/by-host/:host/pizza/catalog', public: true },
    { params: PublicHostParams },
    async (c, { params }) => {
      const catalog = await getPublicCatalog(params.host);
      // Só na resposta certa: um erro não deve ficar em cache.
      c.header('cache-control', 'public, max-age=10');
      return c.json(catalog);
    },
  );

  // Sem originGuard: a rota é anônima e não grava nada (decisão 60).
  route(
    app,
    { method: 'post', path: '/public/stores/by-host/:host/pizza/quote', public: true },
    { params: PublicHostParams, body: PizzaItemInput },
    async (c, { params, body }) => {
      c.header('cache-control', 'no-store');
      return c.json(await quote(params.host, body));
    },
  );
}

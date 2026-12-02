// Rotas do catálogo de produtos sem sessão, para a loja (spec 004, 9.1).
import { ProductItemInput, PublicHostParams } from '@foodflow/contracts';
import type { Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import { getPublicProductCatalog, quoteProduct } from './product-catalog.service.js';

export function registerProductCatalogPublicRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/public/stores/by-host/:host/products/catalog', public: true },
    { params: PublicHostParams },
    async (c, { params }) => {
      const catalog = await getPublicProductCatalog(params.host);
      // Só na resposta certa: um erro não deve ficar em cache.
      c.header('cache-control', 'public, max-age=10');
      return c.json(catalog);
    },
  );

  // Sem originGuard: a rota é anônima e não grava nada (decisão 60).
  route(
    app,
    { method: 'post', path: '/public/stores/by-host/:host/products/quote', public: true },
    { params: PublicHostParams, body: ProductItemInput },
    async (c, { params, body }) => {
      c.header('cache-control', 'no-store');
      return c.json(await quoteProduct(params.host, body));
    },
  );
}

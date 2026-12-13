// Rotas de Unidades sem sessão, para a loja (spec 000, 10.3).
import { DeliveryAreaQuery, PublicHostParams } from '@foodflow/contracts';
import type { Hono } from 'hono';
import { clientIp, normalizeIp } from '../../platform/auth/client-ip.js';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import { findDeliveryArea } from './units.delivery-area.js';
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

  // O servidor localiza o endereço e devolve só o bairro (decisão 209).
  route(
    app,
    { method: 'get', path: '/public/stores/by-host/:host/delivery-area', public: true },
    { params: PublicHostParams, query: DeliveryAreaQuery },
    async (c, { params, query }) => {
      c.header('cache-control', 'no-store');
      return c.json(
        await findDeliveryArea(
          {
            host: params.host,
            ip: normalizeIp(clientIp(c)),
            clock: c.get('clock'),
            fetch: c.get('fetch'),
          },
          query,
        ),
      );
    },
  );
}

// O POST público que grava o pedido (spec 006, 9.1; ADR-002). O storeOriginGuard e o no-store
// entram no app.ts, antes desta rota.
import { PlaceOrderInput, PublicHostParams } from '@foodflow/contracts';
import type { Hono } from 'hono';
import { clientIp, normalizeIp } from '../../platform/auth/client-ip.js';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import { getPublicOrder, placeOrder } from './orders.service.js';

export function registerOrdersPublicRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'post', path: '/public/stores/by-host/:host/orders', public: true },
    { params: PublicHostParams, body: PlaceOrderInput },
    async (c, { params, body }) => {
      const { result, created, logFields } = await placeOrder(
        { host: params.host, ip: normalizeIp(clientIp(c)), clock: c.get('clock') },
        body,
      );
      // Só ids e o número: telefone, nome, endereço e token nunca vão para o log.
      if (logFields) c.get('logger').info(logFields, 'pedido criado');
      return c.json(result, created ? 201 : 200);
    },
  );

  // O token vai no header X-Order-Token, não no caminho (decisão 116).
  route(
    app,
    { method: 'get', path: '/public/stores/by-host/:host/orders/track', public: true },
    { params: PublicHostParams },
    async (c, { params }) =>
      c.json(await getPublicOrder(params.host, c.req.header('x-order-token'))),
  );
}

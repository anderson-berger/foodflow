// HTTP do painel de pedidos (spec 006, 9.3): contrato, permissão e chamada do service.
import {
  SetOrderStatusInput,
  SetPaymentStatusInput,
  StaffOrderListQuery,
  UnitIdParams,
} from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { getOrder, listOrders, setOrderStatus, setPaymentStatus } from './orders.staff.service.js';

const OrderIdParams = z.object({ id: z.uuid() });

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

export function registerOrdersStaffRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/staff/units/:unitId/orders', permission: 'orders.read' },
    { params: UnitIdParams, query: StaffOrderListQuery },
    async (c, { params, query }) =>
      c.json(await listOrders(serviceContext(c), params.unitId, query)),
  );

  route(
    app,
    { method: 'get', path: '/staff/orders/:id', permission: 'orders.read' },
    { params: OrderIdParams },
    async (c, { params }) => c.json(await getOrder(serviceContext(c), params.id)),
  );

  // A menor permissão (orders.advance); o service confere a do destino (S2).
  route(
    app,
    { method: 'post', path: '/staff/orders/:id/status', permission: 'orders.advance' },
    { params: OrderIdParams, body: SetOrderStatusInput },
    async (c, { params, body }) => c.json(await setOrderStatus(serviceContext(c), params.id, body)),
  );

  route(
    app,
    { method: 'post', path: '/staff/orders/:id/payment', permission: 'orders.manage' },
    { params: OrderIdParams, body: SetPaymentStatusInput },
    async (c, { params, body }) =>
      c.json(await setPaymentStatus(serviceContext(c), params.id, body)),
  );
}

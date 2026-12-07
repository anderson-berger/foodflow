// HTTP do cadastro de cupons (spec 008, seção 7): contrato, permissão e chamada.
import {
  ArchiveCouponInput,
  CouponIdParams,
  CreateCouponInput,
  UpdateCouponInput,
} from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { archiveCoupon, createCoupon, listCoupons, updateCoupon } from './coupons.service.js';

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

export function registerCouponsRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/staff/coupons', permission: 'coupons.manage' },
    {},
    async (c) => c.json(await listCoupons(serviceContext(c))),
  );

  route(
    app,
    { method: 'post', path: '/staff/coupons', permission: 'coupons.manage' },
    { body: CreateCouponInput },
    async (c, { body }) => c.json(await createCoupon(serviceContext(c), body), 201),
  );

  route(
    app,
    { method: 'patch', path: '/staff/coupons/:couponId', permission: 'coupons.manage' },
    { params: CouponIdParams, body: UpdateCouponInput },
    async (c, { params, body }) =>
      c.json(await updateCoupon(serviceContext(c), params.couponId, body)),
  );

  route(
    app,
    { method: 'post', path: '/staff/coupons/:couponId/archive', permission: 'coupons.manage' },
    { params: CouponIdParams, body: ArchiveCouponInput },
    async (c, { params, body }) => {
      await archiveCoupon(serviceContext(c), params.couponId, body);
      return c.body(null, 204);
    },
  );
}

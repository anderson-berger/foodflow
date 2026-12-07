// A prévia pública do cupom (spec 008, seção 7). O storeOriginGuard e o no-store entram no app.ts.
import { CheckCouponInput, PublicHostParams } from '@foodflow/contracts';
import type { Hono } from 'hono';
import { clientIp, normalizeIp } from '../../platform/auth/client-ip.js';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import { checkCoupon } from './coupons.public.service.js';

export function registerCouponsPublicRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'post', path: '/public/stores/by-host/:host/coupons/check', public: true },
    { params: PublicHostParams, body: CheckCouponInput },
    async (c, { params, body }) =>
      c.json(
        await checkCoupon(
          { host: params.host, ip: normalizeIp(clientIp(c)), clock: c.get('clock') },
          body,
        ),
      ),
  );
}

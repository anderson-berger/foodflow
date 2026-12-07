// A prévia pública e as funções que o pedido e a loja usam (spec 008, seção 7). Nada de HTTP aqui.
import { couponDiscount, type CheckCouponInput, type PublicCoupon } from '@foodflow/contracts';
import { throttle } from '../../platform/auth/throttle.js';
import type { Clock } from '../../platform/clock.js';
import { tenantTimeZone } from '../../platform/db/global-repos/tenant-time-zone.js';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import { toPublicCoupon, toRule } from './coupons.mapper.js';
import * as repo from './coupons.repository.js';
import { checkCoupon as confer } from './coupons.rules.js';
import { couponSituation, localDate } from './coupons.situation.js';

export const COUPON_CHECK_LIMIT = { limit: 30, windowSeconds: 60 * 60 } as const;

interface CheckContext {
  host: string;
  /** IP já normalizado. */
  ip: string;
  clock: Clock;
}

/** A prévia: confere de 1 a 6, sem trava. 200 com o cupom ou 422 com o motivo. */
export async function checkCoupon(
  { host, ip, clock }: CheckContext,
  input: CheckCouponInput,
): Promise<PublicCoupon> {
  const { tenantId } = await resolvePublicTenant(host);
  await throttle.reserveCharges(
    [{ key: `coupon_check_ip:${ip}`, ...COUPON_CHECK_LIMIT }],
    clock.now(),
  );
  const timeZone = await tenantTimeZone(tenantId);
  return withTenant({ tenantId, accountId: null }, async (tx) =>
    toPublicCoupon(
      await confer(tx, {
        code: input.code,
        today: localDate(clock.now(), timeZone),
        phone: input.phone,
        lock: false,
      }),
    ),
  );
}

export interface AppliedCoupon {
  couponId: string;
  code: string;
  discountCents: number;
}

/** O envio: confere de 1 a 7 com a trava da decisão 136. */
export async function applyCoupon(
  tx: TenantTx,
  args: { code: string; phone: string; subtotalCents: number; now: Date; timeZone: string },
): Promise<AppliedCoupon> {
  const row = await confer(tx, {
    code: args.code,
    today: localDate(args.now, args.timeZone),
    phone: args.phone,
    lock: true,
  });
  const rule = toRule(row);
  const discount = couponDiscount(rule, args.subtotalCents);
  if (!discount.ok) {
    throw new AppError('coupon_min_order', [
      { path: 'minOrderCents', issue: String(rule.minOrderCents) },
    ]);
  }
  return { couponId: row.id, code: row.code, discountCents: discount.discountCents };
}

/** Decisão 142: o divulgado que passa de 1 a 4. A 5 e a 6 não rodam: a faixa não sabe o cliente. */
export async function findFeaturedCoupon(
  tx: TenantTx,
  now: Date,
  timeZone: string,
): Promise<PublicCoupon | null> {
  const row = await repo.findFeatured(tx);
  if (!row) return null;
  const uses = row.maxUses === null ? 0 : ((await repo.countUses(tx, [row.id])).get(row.id) ?? 0);
  const situation = couponSituation(row, uses, localDate(now, timeZone));
  return situation === 'active' ? toPublicCoupon(row) : null;
}

// A conferência do cupom (spec 008, 4.1, de 1 a 6). A 7 é da couponDiscount.
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { CouponRow } from './coupons.repository.js';
import * as repo from './coupons.repository.js';

/** Quem confere: a prévia sem trava; o envio com trava e com o subtotal. */
export interface CouponCheck {
  code: string;
  /** Data local do restaurante ('YYYY-MM-DD'), de localDate. */
  today: string;
  /** Sem telefone, a 5 e a 6 não rodam (prévia sem telefone). */
  phone?: string | undefined;
  /** Só no envio: trava a linha do cupom antes de contar os usos (decisão 136). */
  lock: boolean;
}

/** Para na primeira que falha. Devolve a linha do cupom. */
export async function checkCoupon(tx: TenantTx, check: CouponCheck): Promise<CouponRow> {
  const row = await repo.findByCode(tx, check.code, { lock: check.lock });
  if (!row) throw new AppError('coupon_not_found');
  if (row.startsOn !== null && row.startsOn > check.today) {
    throw new AppError('coupon_not_started', [{ path: 'startsOn', issue: row.startsOn }]);
  }
  if (row.endsOn !== null && row.endsOn < check.today) throw new AppError('coupon_expired');
  if (row.maxUses !== null) {
    const uses = (await repo.countUses(tx, [row.id])).get(row.id) ?? 0;
    if (uses >= row.maxUses) throw new AppError('coupon_exhausted');
  }
  if (check.phone !== undefined) {
    if (
      row.maxUsesPerPhone !== null &&
      (await repo.countPhoneUses(tx, row.id, check.phone)) >= row.maxUsesPerPhone
    ) {
      throw new AppError('coupon_phone_limit');
    }
    if (row.firstOrderOnly && (await repo.hasOrderByPhone(tx, check.phone))) {
      throw new AppError('coupon_first_order_only');
    }
  }
  return row;
}

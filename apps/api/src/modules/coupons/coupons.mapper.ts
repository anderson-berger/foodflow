// Linha do banco para o contrato (spec 008, seções 4 e 7).
import { CouponRule, type PublicCoupon, type StaffCoupon } from '@foodflow/contracts';
import type { CouponRow } from './coupons.repository.js';
import { couponSituation } from './coupons.situation.js';

/** Os campos do formulário, como o banco os guarda. */
export type CouponFields = Omit<StaffCoupon, 'id' | 'uses' | 'situation' | 'version'>;

export function toRule(row: CouponRow): CouponRule {
  return CouponRule.parse(
    row.kind === 'percent'
      ? { kind: 'percent', percent: row.percent, minOrderCents: row.minOrderCents }
      : { kind: 'fixed', amountCents: row.amountCents, minOrderCents: row.minOrderCents },
  );
}

export function toFields(row: CouponRow): CouponFields {
  return {
    code: row.code,
    rule: toRule(row),
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    maxUses: row.maxUses,
    maxUsesPerPhone: row.maxUsesPerPhone,
    firstOrderOnly: row.firstOrderOnly,
    active: row.active,
    featured: row.featured,
  };
}

export function toStaffCoupon(row: CouponRow, uses: number, today: string): StaffCoupon {
  const fields = toFields(row);
  return {
    id: row.id,
    ...fields,
    uses,
    situation: couponSituation(fields, uses, today),
    version: row.version,
  };
}

/** A faixa da loja e a resposta da prévia. */
export function toPublicCoupon(row: CouponRow): PublicCoupon {
  return {
    code: row.code,
    rule: toRule(row),
    firstOrderOnly: row.firstOrderOnly,
    endsOn: row.endsOn,
  };
}

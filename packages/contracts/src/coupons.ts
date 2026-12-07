// Cupom de desconto (spec 008): regra, formulário do admin, faixa da loja e cálculo do desconto.
import { z } from 'zod';
import { CustomerPhone } from './orders.js';
import { inputVersion } from './version.js';

const cents = z.number().int().min(0);
const minOrderCents = cents.max(10_000_000);

/** C1: tira todo espaço e põe em maiúsculas antes de validar. */
export const CouponCode = z
  .string()
  .transform((v) => v.replace(/\s+/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{3,20}$/));
export type CouponCode = z.infer<typeof CouponCode>;

/** C2, C3 e decisão 135: o desconto fica sempre abaixo do subtotal. */
export const CouponRule = z
  .discriminatedUnion('kind', [
    z.object({
      kind: z.literal('percent'),
      percent: z.number().int().min(1).max(99),
      minOrderCents,
    }),
    z.object({
      kind: z.literal('fixed'),
      amountCents: z.number().int().min(1).max(100_000),
      minOrderCents,
    }),
  ])
  .refine((r) => r.kind === 'percent' || r.minOrderCents > r.amountCents, {
    message: 'O pedido mínimo precisa ser maior que o desconto',
    path: ['minOrderCents'],
  });
export type CouponRule = z.infer<typeof CouponRule>;

/** C8. Pura: a API (pedidos/cupom) e a loja (loja/cupom-checkout) usam a mesma. */
export function couponDiscount(
  rule: CouponRule,
  subtotalCents: number,
): { ok: true; discountCents: number } | { ok: false; reason: 'coupon_min_order' } {
  if (subtotalCents < rule.minOrderCents) return { ok: false, reason: 'coupon_min_order' };
  const discountCents =
    rule.kind === 'percent' ? Math.floor((subtotalCents * rule.percent) / 100) : rule.amountCents;
  return { ok: true, discountCents };
}

export const COUPON_SITUATIONS = ['active', 'paused', 'scheduled', 'expired', 'exhausted'] as const;
export const CouponSituation = z.enum(COUPON_SITUATIONS);
export type CouponSituation = z.infer<typeof CouponSituation>;

/** A faixa da loja (seção 9) e a resposta da prévia (seção 7). */
export const PublicCoupon = z.object({
  code: z.string(),
  rule: CouponRule,
  firstOrderOnly: z.boolean(),
  endsOn: z.iso.date().nullable(),
});
export type PublicCoupon = z.infer<typeof PublicCoupon>;

export const CheckCouponInput = z.object({ code: CouponCode, phone: CustomerPhone.optional() });
export type CheckCouponInput = z.infer<typeof CheckCouponInput>;

/** Campos do formulário do admin (seção 8). Sem refine: o Update usa .partial(). */
const CouponFields = z.object({
  code: CouponCode,
  rule: CouponRule,
  startsOn: z.iso.date().nullable(),
  endsOn: z.iso.date().nullable(),
  maxUses: z.number().int().min(1).max(100_000).nullable(),
  maxUsesPerPhone: z.number().int().min(1).max(100_000).nullable(),
  firstOrderOnly: z.boolean(),
  active: z.boolean(),
  featured: z.boolean(),
});

/** Passa se uma das datas falta. No Update com uma só, a API confere contra o valor gravado. */
const datesInOrder = (c: {
  startsOn?: string | null | undefined;
  endsOn?: string | null | undefined;
}): boolean => c.startsOn == null || c.endsOn == null || c.startsOn <= c.endsOn;
const datesOrderIssue = {
  path: ['endsOn'],
  message: 'A data final não pode ser antes da inicial',
};

export const CreateCouponInput = CouponFields.refine(datesInOrder, datesOrderIssue);
export type CreateCouponInput = z.infer<typeof CreateCouponInput>;

export const UpdateCouponInput = CouponFields.partial()
  .extend({ version: inputVersion })
  .refine(datesInOrder, datesOrderIssue);
export type UpdateCouponInput = z.infer<typeof UpdateCouponInput>;

export const StaffCoupon = CouponFields.extend({
  id: z.uuid(),
  uses: z.number().int().min(0),
  situation: CouponSituation,
  version: z.number().int().min(1),
});
export type StaffCoupon = z.infer<typeof StaffCoupon>;

export const StaffCouponList = z.object({ coupons: z.array(StaffCoupon) });
export type StaffCouponList = z.infer<typeof StaffCouponList>;

export const ArchiveCouponInput = z.object({ version: inputVersion });
export type ArchiveCouponInput = z.infer<typeof ArchiveCouponInput>;
export const CouponIdParams = z.object({ couponId: z.uuid() });

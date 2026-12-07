// /api/staff/coupons (spec 008, seção 7).
import {
  StaffCoupon,
  StaffCouponList,
  type ArchiveCouponInput,
  type CreateCouponInput,
  type UpdateCouponInput,
} from '@foodflow/contracts';
import { z } from 'zod';
import type { Request } from './http.js';

// O CouponCode tem transform: a entrada é o lado de entrada do Zod, como o NewProduct do products-staff.ts.
export type NewCoupon = z.input<typeof CreateCouponInput>;
export type CouponChanges = z.input<typeof UpdateCouponInput>;

const base = '/staff/coupons';

export function couponsStaffApi(request: Request) {
  return {
    listCoupons: () => request(base, StaffCouponList),
    createCoupon: (input: NewCoupon) => request(base, StaffCoupon, { method: 'POST', body: input }),
    updateCoupon: (id: string, input: CouponChanges) =>
      request(`${base}/${id}`, StaffCoupon, { method: 'PATCH', body: input }),
    archiveCoupon: (id: string, input: ArchiveCouponInput) =>
      request(`${base}/${id}/archive`, z.void(), { method: 'POST', body: input }),
  };
}

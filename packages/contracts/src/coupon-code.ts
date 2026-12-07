// O código do cupom (C1). Arquivo próprio: o orders.ts e o coupons.ts usam, e um não importa o outro.
import { z } from 'zod';

/** C1: tira todo espaço e põe em maiúsculas antes de validar. */
export const CouponCode = z
  .string()
  .transform((v) => v.replace(/\s+/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{3,20}$/));
export type CouponCode = z.infer<typeof CouponCode>;

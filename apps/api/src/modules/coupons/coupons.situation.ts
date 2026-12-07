// Situação do cupom (spec 008, C10). Funções puras, sem banco.
import type { CouponSituation } from '@foodflow/contracts';

/** 'YYYY-MM-DD' no fuso do restaurante. O en-CA formata assim. */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** C10, sem o archived. A ordem importa: pausado vence agendado, que vence expirado, que vence esgotado. */
export function couponSituation(
  coupon: {
    active: boolean;
    startsOn: string | null;
    endsOn: string | null;
    maxUses: number | null;
  },
  uses: number,
  today: string,
): CouponSituation {
  if (!coupon.active) return 'paused';
  if (coupon.startsOn !== null && today < coupon.startsOn) return 'scheduled';
  if (coupon.endsOn !== null && today > coupon.endsOn) return 'expired';
  if (coupon.maxUses !== null && uses >= coupon.maxUses) return 'exhausted';
  return 'active';
}

// Formulário de cupom: valores da tela ↔ contrato.
import type { CouponChanges, NewCoupon } from '@foodflow/api-client';
import type { CouponRule, StaffCoupon } from '@foodflow/contracts';
import { formatReais, parseReais } from '../pizza-catalog/money';

export interface CouponFormValues {
  code: string;
  kind: 'percent' | 'fixed';
  /** "10" no percent; "15,00" no fixed. */
  value: string;
  /** Em reais; vazio é 0. */
  minOrder: string;
  /** 'YYYY-MM-DD' ou vazio (o input type="date" dá esse formato). */
  startsOn: string;
  endsOn: string;
  /** Vazio é sem limite. */
  maxUses: string;
  maxUsesPerPhone: string;
  firstOrderOnly: boolean;
  featured: boolean;
}

const normalizeCode = (code: string): string => code.replace(/\s+/g, '').toUpperCase();
const text = (n: number | null): string => (n === null ? '' : String(n));

export function toCouponForm(coupon?: StaffCoupon): CouponFormValues {
  if (!coupon) {
    return {
      code: '',
      kind: 'percent',
      value: '',
      minOrder: '',
      startsOn: '',
      endsOn: '',
      maxUses: '',
      maxUsesPerPhone: '',
      firstOrderOnly: false,
      featured: false,
    };
  }
  const { rule } = coupon;
  return {
    code: coupon.code,
    kind: rule.kind,
    value: rule.kind === 'percent' ? String(rule.percent) : formatReais(rule.amountCents),
    minOrder: formatReais(rule.minOrderCents),
    startsOn: coupon.startsOn ?? '',
    endsOn: coupon.endsOn ?? '',
    maxUses: text(coupon.maxUses),
    maxUsesPerPhone: text(coupon.maxUsesPerPhone),
    firstOrderOnly: coupon.firstOrderOnly,
    featured: coupon.featured,
  };
}

/** Mínimo em centavos: vazio é 0; texto inválido, null. */
const minOrderCents = (values: CouponFormValues): number | null =>
  values.minOrder.trim() === '' ? 0 : parseReais(values.minOrder);

/** Valor do desconto: percentual inteiro ou centavos; null se inválido. */
function valueOf(values: CouponFormValues): number | null {
  const raw = values.value.trim();
  if (values.kind === 'percent') {
    if (!/^\d+$/.test(raw)) return null;
    const percent = Number(raw);
    return percent >= 1 && percent <= 99 ? percent : null;
  }
  const cents = parseReais(raw);
  return cents !== null && cents >= 1 && cents <= 100_000 ? cents : null;
}

/** A regra que o form descreve, ou null se o valor ainda não é válido (para a frase ao vivo). */
export function ruleOf(values: CouponFormValues): CouponRule | null {
  const value = valueOf(values);
  const min = minOrderCents(values);
  if (value === null || min === null) return null;
  return values.kind === 'percent'
    ? { kind: 'percent', percent: value, minOrderCents: min }
    : { kind: 'fixed', amountCents: value, minOrderCents: min };
}

const limitInvalid = (raw: string): boolean => {
  const t = raw.trim();
  if (t === '') return false;
  if (!/^\d+$/.test(t)) return true;
  const n = Number(t);
  return n < 1 || n > 100_000;
};

/** A primeira mensagem de erro, ou null. */
export function couponFormError(values: CouponFormValues): string | null {
  if (!/^[A-Z0-9]{3,20}$/.test(normalizeCode(values.code))) {
    return 'Código: de 3 a 20 letras ou números, sem acento';
  }
  const value = valueOf(values);
  if (value === null) {
    return values.kind === 'percent'
      ? 'Percentual: de 1 a 99'
      : 'Desconto: de R$ 0,01 a R$ 1.000,00';
  }
  const min = minOrderCents(values);
  if (min === null) return 'Pedido mínimo inválido';
  if (values.kind === 'fixed' && min <= value) {
    return 'O pedido mínimo precisa ser maior que o desconto';
  }
  if (values.startsOn && values.endsOn && values.startsOn > values.endsOn) {
    return 'A data final não pode ser antes da inicial';
  }
  if (limitInvalid(values.maxUses) || limitInvalid(values.maxUsesPerPhone)) {
    return 'Limite de usos: de 1 a 100.000';
  }
  return null;
}

const orNull = (s: string): string | null => (s === '' ? null : s);
const limitOf = (s: string): number | null => (s.trim() === '' ? null : Number(s.trim()));

/** Só com o form válido. Cupom novo nasce ativo. */
export function toCreateCouponInput(values: CouponFormValues): NewCoupon {
  return {
    code: normalizeCode(values.code),
    rule: ruleOf(values)!,
    startsOn: orNull(values.startsOn),
    endsOn: orNull(values.endsOn),
    maxUses: limitOf(values.maxUses),
    maxUsesPerPhone: limitOf(values.maxUsesPerPhone),
    firstOrderOnly: values.firstOrderOnly,
    active: true,
    featured: values.featured,
  };
}

const sameRule = (a: CouponRule, b: CouponRule): boolean =>
  a.kind === b.kind &&
  a.minOrderCents === b.minOrderCents &&
  (a.kind === 'percent'
    ? b.kind === 'percent' && a.percent === b.percent
    : b.kind === 'fixed' && a.amountCents === b.amountCents);

/** Só o que mudou, sem o version; null se nada mudou. A regra vai inteira se qualquer parte dela mudou. */
export function couponChanges(
  before: StaffCoupon,
  values: CouponFormValues,
): Omit<CouponChanges, 'version'> | null {
  const code = normalizeCode(values.code);
  const rule = ruleOf(values);
  const startsOn = orNull(values.startsOn);
  const endsOn = orNull(values.endsOn);
  const maxUses = limitOf(values.maxUses);
  const maxUsesPerPhone = limitOf(values.maxUsesPerPhone);
  const changes = {
    ...(code !== before.code && { code }),
    ...(rule !== null && !sameRule(rule, before.rule) && { rule }),
    ...(startsOn !== before.startsOn && { startsOn }),
    ...(endsOn !== before.endsOn && { endsOn }),
    ...(maxUses !== before.maxUses && { maxUses }),
    ...(maxUsesPerPhone !== before.maxUsesPerPhone && { maxUsesPerPhone }),
    ...(values.firstOrderOnly !== before.firstOrderOnly && {
      firstOrderOnly: values.firstOrderOnly,
    }),
    ...(values.featured !== before.featured && { featured: values.featured }),
  };
  return Object.keys(changes).length === 0 ? null : changes;
}

// Cupom em texto para a tela: frase, desconto, validade, usos e situação. Puro, sem Vue.
import type { CouponRule, CouponSituation } from '@foodflow/contracts';
import { formatCents } from '../pizza-catalog/money';

const NBSP = String.fromCharCode(160);

/** "R$ 50" ou "R$ 15,50". O formatCents usa espaço sem quebra; aqui vai espaço comum. */
const reais = (cents: number): string =>
  formatCents(cents).replaceAll(NBSP, ' ').replace(/,00$/, '');

/** "2026-12-31" → "31/12". */
const dayMonth = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

export function discountText(rule: CouponRule): string {
  return rule.kind === 'percent' ? `${rule.percent}%` : reais(rule.amountCents);
}

export function couponPhrase(c: {
  rule: CouponRule;
  startsOn: string | null;
  endsOn: string | null;
  firstOrderOnly: boolean;
}): string {
  const min = c.rule.minOrderCents;
  const parts = [
    min > 0
      ? `${discountText(c.rule)} em pedidos a partir de ${reais(min)}`
      : `${discountText(c.rule)} em qualquer pedido`,
  ];
  if (c.startsOn && c.endsOn) parts.push(`de ${dayMonth(c.startsOn)} até ${dayMonth(c.endsOn)}`);
  else if (c.endsOn) parts.push(`até ${dayMonth(c.endsOn)}`);
  else if (c.startsOn) parts.push(`a partir de ${dayMonth(c.startsOn)}`);
  if (c.firstOrderOnly) parts.push('só no primeiro pedido');
  return parts.join(', ');
}

/** A coluna Validade da lista. */
export function validityText(startsOn: string | null, endsOn: string | null): string {
  if (startsOn && endsOn) return `${dayMonth(startsOn)} a ${dayMonth(endsOn)}`;
  if (endsOn) return `até ${dayMonth(endsOn)}`;
  if (startsOn) return `a partir de ${dayMonth(startsOn)}`;
  return 'Sem prazo';
}

export function usesText(uses: number, maxUses: number | null): string {
  return maxUses === null ? String(uses) : `${uses} de ${maxUses}`;
}

/** O desconto como a tabela mostra: "10%" ou "R$ 15,50" (com espaço sem quebra). */
export function discountCell(rule: CouponRule): string {
  return rule.kind === 'percent' ? discountText(rule) : formatCents(rule.amountCents);
}

/** A linha de baixo do cupom no celular: desconto, mínimo, validade e usos. */
export function couponRowText(c: {
  rule: CouponRule;
  startsOn: string | null;
  endsOn: string | null;
  uses: number;
  maxUses: number | null;
}): string {
  const min = c.rule.minOrderCents;
  return [
    discountCell(c.rule),
    min > 0 ? `mín. ${reais(min)}` : null,
    validityText(c.startsOn, c.endsOn),
    `${usesText(c.uses, c.maxUses)} ${c.uses === 1 && c.maxUses === null ? 'uso' : 'usos'}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export const SITUATION_LABEL: Record<CouponSituation, string> = {
  active: 'Ativo',
  paused: 'Pausado',
  scheduled: 'Agendado',
  expired: 'Expirado',
  exhausted: 'Esgotado',
};

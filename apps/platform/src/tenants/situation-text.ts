// A situação do restaurante em texto (spec 010, 4.5): último pedido, números e selos.
import type { TenantSituation } from '@foodflow/contracts';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Meia-noite local do dia de `date`, para contar dias de calendário e não blocos de 24 h. */
const dayStart = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

const pad = (n: number): string => String(n).padStart(2, '0');

/** "hoje, 20:15", "ontem", "há 5 dias" ou "nunca"; no fuso do navegador. */
export function lastOrderText(iso: string | null, now: Date): string {
  if (iso === null) return 'nunca';
  const at = new Date(iso);
  const days = Math.round((dayStart(now) - dayStart(at)) / DAY_MS);
  if (days <= 0) return `hoje, ${pad(at.getHours())}:${pad(at.getMinutes())}`;
  if (days === 1) return 'ontem';
  return `há ${days} dias`;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const ordersMonthText = (s: TenantSituation): string => `${s.ordersThisMonth} no mês`;
export const unacceptedText = (s: TenantSituation): string =>
  `${s.autoCancelledThisMonth} sem aceite`;
export const failuresText = (s: TenantSituation): string => plural(s.failures7d, 'falha', 'falhas');

/** A linha do cartão no celular. */
export const situationLine = (s: TenantSituation, now: Date): string =>
  [
    `Último pedido: ${lastOrderText(s.lastOrderAt, now)}`,
    ordersMonthText(s),
    unacceptedText(s),
    failuresText(s),
  ].join(' · ');

export interface SituationBadge {
  label: string;
  color: string;
  test: string;
}

/** Selos ao lado do status: acesso pendente (dono sem senha) e suporte ativo. */
export function situationBadges(s: TenantSituation): SituationBadge[] {
  const badges: SituationBadge[] = [];
  if (s.ownerAccess === 'pending') {
    badges.push({ label: 'Acesso pendente', color: 'warning', test: 'badge-pending' });
  }
  if (s.activeSupport.length > 0) {
    badges.push({ label: 'Suporte ativo', color: 'info', test: 'badge-support' });
  }
  return badges;
}

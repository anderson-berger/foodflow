// A barra de condições e o diálogo de horários da loja (spec 005, seção 11).
import type { PublicStore } from '@foodflow/contracts';
import { formatCents } from '../format.js';
import { weekdayName } from './status-text.js';
import { zonedParts } from './zoned-time.js';

type StoreUnit = PublicStore['units'][number];

/** Os pedaços da barra, na ordem: entrega, tempo, pedido mínimo, retirada. */
export function deliverySummary(unit: StoreUnit): string[] {
  const { delivery, pickup } = unit;
  const parts: string[] = [];
  if (delivery.mode === 'fixed' && delivery.feeCents !== null) {
    parts.push(`Entrega ${formatCents(delivery.feeCents)}`);
  } else if (delivery.mode === 'neighborhoods' && delivery.neighborhoods.length > 0) {
    const lowest = Math.min(...delivery.neighborhoods.map((n) => n.feeCents));
    parts.push(`Entrega a partir de ${formatCents(lowest)}`);
  }
  if (parts.length > 0 && delivery.minutes) {
    parts.push(`${delivery.minutes.min}–${delivery.minutes.max} min`);
  }
  if (unit.minOrderCents > 0) parts.push(`Pedido mínimo ${formatCents(unit.minOrderCents)}`);
  if (pickup.enabled) parts.push('Retirada no balcão');
  return parts;
}

const PAYMENT_LABELS = [
  ['cash', 'Dinheiro'],
  ['pix', 'Pix'],
  ['credit', 'Cartão de crédito'],
  ['debit', 'Cartão de débito'],
  ['mealVoucher', 'Vale-refeição'],
] as const;

export function paymentNames(payments: StoreUnit['payments']): string[] {
  return PAYMENT_LABELS.filter(([key]) => payments[key]).map(([, label]) => label);
}

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (minute: number) => `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;

function shiftText(shift: StoreUnit['week'][number]): string {
  if (shift.opensAt === shift.closesAt) return '24 horas';
  const text = `${hhmm(shift.opensAt)} às ${hhmm(shift.closesAt)}`;
  return shift.closesAt < shift.opensAt ? `${text} (vira o dia)` : text;
}

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export interface WeekRow {
  label: string;
  text: string; // os turnos, ou "Fechado"
}

/** 7 linhas a partir de hoje no fuso da loja ("Hoje", "Amanhã", depois o nome do dia). */
export function weekRows(week: StoreUnit['week'], now: Date, timeZone: string): WeekRow[] {
  const today = zonedParts(now, timeZone).weekday;
  return Array.from({ length: 7 }, (_, offset) => {
    const weekday = (today + offset) % 7;
    const label =
      offset === 0 ? 'Hoje' : offset === 1 ? 'Amanhã' : capitalize(weekdayName(weekday));
    const shifts = week
      .filter((shift) => shift.weekday === weekday)
      .sort((a, b) => a.opensAt - b.opensAt)
      .map(shiftText);
    return { label, text: shifts.length > 0 ? shifts.join(', ') : 'Fechado' };
  });
}

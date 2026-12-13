// Os textos do estado da unidade na loja (spec 005, seção 11). Hora do fuso do restaurante.
import type { OpeningStatus, PublicStore } from '@foodflow/contracts';
import { zonedClock, zonedDaysAhead, zonedParts } from './zoned-time.js';

type StoreUnit = PublicStore['units'][number];

/** A primeira unidade aberta; sem nenhuma, a primeira; sem unidades, null (decisão 92). */
export function primaryUnit(store: PublicStore): StoreUnit | null {
  return store.units.find((unit) => unit.status.open) ?? store.units[0] ?? null;
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;

export const weekdayName = (weekday: number): string => WEEKDAYS[weekday] ?? '';

/** "hoje às 18:00", "amanhã às 18:00" ou "sexta às 18:00"; `today` é o prefixo de hoje. */
function when(date: Date, now: Date, today: string, timeZone: string): string {
  const ahead = zonedDaysAhead(date, now, timeZone);
  const day =
    ahead <= 0
      ? today
      : ahead === 1
        ? 'amanhã '
        : `${weekdayName(zonedParts(date, timeZone).weekday)} `;
  return `${day}às ${zonedClock(date, timeZone)}`;
}

export function statusText(status: OpeningStatus, now: Date): string {
  const zone = status.timeZone;
  if (status.open) {
    return status.closesAt
      ? `Aberta · fecha às ${zonedClock(new Date(status.closesAt), zone)}`
      : 'Aberta';
  }
  if (!status.opensAt) return status.paused ? 'Pausada' : 'Fechada';
  const opensAt = new Date(status.opensAt);
  if (status.paused) return `Pausada · volta ${when(opensAt, now, '', zone)}`;
  return `Fechada · abre ${when(opensAt, now, 'hoje ', zone)}`;
}

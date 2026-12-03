// Os textos do estado da unidade na loja (spec 005, seção 11). Hora local do navegador.
import type { OpeningStatus, PublicStore } from '@foodflow/contracts';

type StoreUnit = PublicStore['units'][number];

/** A primeira unidade aberta; sem nenhuma, a primeira; sem unidades, null (decisão 92). */
export function primaryUnit(store: PublicStore): StoreUnit | null {
  return store.units.find((unit) => unit.status.open) ?? store.units[0] ?? null;
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;

export const weekdayName = (weekday: number): string => WEEKDAYS[weekday] ?? '';

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** Dias de calendário (local) de `now` até `date`. */
function daysAhead(date: Date, now: Date): number {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(date) - start(now)) / 86_400_000);
}

/** "hoje às 18:00", "amanhã às 18:00" ou "sexta às 18:00"; `today` é o prefixo de hoje. */
function when(date: Date, now: Date, today: string): string {
  const ahead = daysAhead(date, now);
  const day = ahead <= 0 ? today : ahead === 1 ? 'amanhã ' : `${weekdayName(date.getDay())} `;
  return `${day}às ${clock(date)}`;
}

export function statusText(status: OpeningStatus, now: Date): string {
  if (status.open) {
    return status.closesAt ? `Aberta · fecha às ${clock(new Date(status.closesAt))}` : 'Aberta';
  }
  if (!status.opensAt) return status.paused ? 'Pausada' : 'Fechada';
  const opensAt = new Date(status.opensAt);
  if (status.paused) return `Pausada · volta ${when(opensAt, now, '')}`;
  return `Fechada · abre ${when(opensAt, now, 'hoje ')}`;
}

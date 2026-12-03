// Até quando vale um esgotado (spec 004, D8). Função pura: o instante vem do banco.
import type { SoldOutMode } from '@foodflow/contracts';

/** Fuso fixo até a spec 005 trazer o da loja (decisão 88). */
const ZONE = 'America/Sao_Paulo';
const RESET_HOUR = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Quantos minutos o relógio local está à frente do UTC naquele instante (negativo no Brasil). */
function offsetMinutes(at: Date): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONE,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  const localAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
  );
  // Os segundos não entram no formato: compara com o instante truncado no minuto.
  const atMinute = Math.floor(at.getTime() / 60_000) * 60_000;
  return (localAsUtc - atMinute) / 60_000;
}

/** next_day: as próximas 05:00 locais estritamente depois de now. manual: null (até reativar). */
export function soldOutUntil(now: Date, mode: SoldOutMode): Date | null {
  if (mode === 'manual') return null;
  const offset = offsetMinutes(now) * 60_000;
  const local = new Date(now.getTime() + offset); // o relógio local, lido como se fosse UTC
  let reset =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), RESET_HOUR) - offset;
  if (reset <= now.getTime()) reset += DAY_MS;
  return new Date(reset);
}

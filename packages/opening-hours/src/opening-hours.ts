// Horário de funcionamento (spec 005, D1 a D5). Função pura: o instante e o fuso vêm de fora.

export interface Shift {
  weekday: number; // 0 = domingo
  opensAt: number; // minutos do dia, 0–1439
  closesAt: number; // menor que opensAt = vira o dia; igual = 24 horas
}

export interface OpeningState {
  open: boolean;
  /** Aberta: quando fecha (fim do turno). */
  closesAt: Date | null;
  /** Fechada: quando abre de novo; null se não há turno. */
  opensAt: Date | null;
  paused: boolean;
}

export const MAX_SHIFTS_PER_DAY = 3;
const DAY = 1440;
const WEEK = 7 * DAY;
const MINUTE_MS = 60_000;

/** O turno como intervalo [start, end) em minutos da semana local. Abre = fecha: 24 horas. */
function interval({ weekday, opensAt, closesAt }: Shift): [number, number] {
  const start = weekday * DAY + opensAt;
  const length = closesAt > opensAt ? closesAt - opensAt : closesAt + DAY - opensAt;
  return [start, start + length];
}

/** Cada turno, e a cópia uma semana antes: o de sábado que vira o dia cobre o domingo. */
function intervals(shifts: readonly Shift[]): [number, number][] {
  return shifts.flatMap((shift) => {
    const [start, end] = interval(shift);
    return [
      [start - WEEK, end - WEEK],
      [start, end],
      [start + WEEK, end + WEEK],
    ];
  });
}

const WEEKDAYS: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** O minuto da semana local de `at`, e o instante truncado no minuto. */
function localMinute(at: Date, timeZone: string): { minute: number; base: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  const minute = WEEKDAYS[parts.weekday!]! * DAY + Number(parts.hour) * 60 + Number(parts.minute);
  return { minute, base: Math.floor(at.getTime() / MINUTE_MS) * MINUTE_MS };
}

const at = (base: number, deltaMinutes: number) => new Date(base + deltaMinutes * MINUTE_MS);

/** O fim do turno que contém now, ou null fora de turno (D4). O fim é exclusivo (D3). */
export function currentShiftEnd(
  shifts: readonly Shift[],
  timeZone: string,
  now: Date,
): Date | null {
  const { minute, base } = localMinute(now, timeZone);
  const containing = intervals(shifts).filter(([start, end]) => start <= minute && minute < end);
  if (containing.length === 0) return null;
  return at(base, Math.max(...containing.map(([, end]) => end)) - minute);
}

/** O início do próximo turno estritamente depois de `from` (D5). */
function nextOpening(shifts: readonly Shift[], timeZone: string, from: Date): Date | null {
  const { minute, base } = localMinute(from, timeZone);
  const starts = intervals(shifts)
    .map(([start]) => start)
    .filter((start) => start > minute);
  return starts.length === 0 ? null : at(base, Math.min(...starts) - minute);
}

export function openingState(
  shifts: readonly Shift[],
  timeZone: string,
  now: Date,
  pausedUntil: Date | null,
): OpeningState {
  const shiftEnd = currentShiftEnd(shifts, timeZone, now);
  if (shiftEnd === null) {
    return {
      open: false,
      closesAt: null,
      opensAt: nextOpening(shifts, timeZone, now),
      paused: false,
    };
  }
  if (pausedUntil !== null && pausedUntil > now) {
    // A pausa acaba antes do turno: reabre nela. Senão, no próximo turno.
    const opensAt = pausedUntil < shiftEnd ? pausedUntil : nextOpening(shifts, timeZone, shiftEnd);
    return { open: false, closesAt: null, opensAt, paused: true };
  }
  return { open: true, closesAt: shiftEnd, opensAt: null, paused: false };
}

/** D1: a primeira violação, ou null. */
export function shiftsError(shifts: readonly Shift[]): 'invalid' | 'too_many' | 'overlap' | null {
  const valid = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;
  if (
    shifts.some(
      (s) => !valid(s.weekday, 6) || !valid(s.opensAt, DAY - 1) || !valid(s.closesAt, DAY - 1),
    )
  ) {
    return 'invalid';
  }
  for (let day = 0; day < 7; day++) {
    if (shifts.filter((s) => s.weekday === day).length > MAX_SHIFTS_PER_DAY) return 'too_many';
  }
  const own = shifts.map(interval);
  const all = intervals(shifts);
  for (const [i, [start, end]] of own.entries()) {
    // Compara com todas as cópias dos outros turnos; a própria cópia de uma semana não encosta.
    const others = all.filter((_, index) => Math.floor(index / 3) !== i);
    if (others.some(([s, e]) => start < e && s < end)) return 'overlap';
  }
  return null;
}

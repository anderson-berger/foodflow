// A semana de turnos no formulário (spec 005, D1 e seção 10): horas como "18:00", um dia por linha.
import type { Shift } from '@foodflow/contracts';
import { MAX_SHIFTS_PER_DAY, shiftsError } from '@foodflow/opening-hours';

export interface ShiftRow {
  opens: string; // "18:00"
  closes: string;
}
/** Índice 0 = domingo. */
export type WeekForm = ShiftRow[][];

/** Os nomes dos dias, de domingo a sábado. */
export const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "18:00" → 1080. null se não for uma hora válida. */
function toMinutes(time: string): number | null {
  const match = TIME.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

const toTime = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export function toWeekForm(shifts: Shift[]): WeekForm {
  return WEEKDAYS.map((_, weekday) =>
    shifts
      .filter((shift) => shift.weekday === weekday)
      .sort((a, b) => a.opensAt - b.opensAt)
      .map((shift) => ({ opens: toTime(shift.opensAt), closes: toTime(shift.closesAt) })),
  );
}

/** Os turnos para a API, ou a mensagem do primeiro erro. */
export function toShifts(week: WeekForm): Shift[] | string {
  const shifts: Shift[] = [];
  for (const [weekday, rows] of week.entries()) {
    if (rows.length > MAX_SHIFTS_PER_DAY) return 'No máximo 3 turnos por dia';
    for (const row of rows) {
      const opensAt = toMinutes(row.opens);
      const closesAt = toMinutes(row.closes);
      if (opensAt === null || closesAt === null) return `Hora inválida em ${WEEKDAYS[weekday]}`;
      shifts.push({ weekday, opensAt, closesAt });
    }
  }
  const error = shiftsError(shifts);
  if (error === 'overlap') return 'Turnos sobrepostos';
  if (error === 'too_many') return 'No máximo 3 turnos por dia';
  if (error === 'invalid') return 'Hora inválida';
  return shifts;
}

/** Repete os turnos do dia nos outros seis. */
export const copyToAllDays = (week: WeekForm, day: number): WeekForm =>
  week.map(() => (week[day] ?? []).map((row) => ({ ...row })));

/** Fecha antes de abrir: o turno termina no dia seguinte. */
export function crossesMidnight(row: ShiftRow): boolean {
  const opens = toMinutes(row.opens);
  const closes = toMinutes(row.closes);
  return opens !== null && closes !== null && closes < opens;
}

/** Abre = fecha: 24 horas. */
export function isAllDay(row: ShiftRow): boolean {
  const opens = toMinutes(row.opens);
  return opens !== null && opens === toMinutes(row.closes);
}

/** A semana editada difere da gravada? */
export function weekDirty(saved: Shift[], week: WeekForm): boolean {
  return JSON.stringify(week) !== JSON.stringify(toWeekForm(saved));
}

/** Liga o dia (com um turno vazio para preencher) ou desliga (limpa os turnos). */
export function setDayOpen(week: WeekForm, day: number, open: boolean): void {
  const rows = week[day];
  if (!rows) return;
  if (!open) rows.splice(0, rows.length);
  else if (rows.length === 0) rows.push({ opens: '', closes: '' });
}

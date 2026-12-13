// A semana de turnos no formulário (spec 005, D1 e seção 10): horas como "18:00", um dia por linha.
import type { Shift } from '@foodflow/contracts';
import { MAX_SHIFTS_PER_DAY, shiftsError } from '@foodflow/opening-hours';
import { zonedParts } from './zoned-time';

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

const cloneRows = (rows: readonly ShiftRow[]): ShiftRow[] => rows.map((row) => ({ ...row }));

/** Copia os turnos do dia `from` para cada dia de `to`; devolve a semana nova, sem mexer na antiga. */
export function copyDays(week: WeekForm, from: number, to: readonly number[]): WeekForm {
  const source = week[from] ?? [];
  return week.map((rows, day) => (to.includes(day) && day !== from ? cloneRows(source) : rows));
}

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

/** O turno que nasce quando se liga um dia sem turnos guardados. */
export const DEFAULT_ROW: Readonly<ShiftRow> = { opens: '18:00', closes: '23:00' };

/**
 * Liga ou desliga o dia. Desligar guarda os turnos em `cache` (da sessão, de quem chama) e esvazia
 * o dia; ligar restaura o que foi guardado ou cria 18:00–23:00. Dia que já tem turnos não muda.
 */
export function setDayOpen(
  week: WeekForm,
  day: number,
  open: boolean,
  cache: Map<number, ShiftRow[]> = new Map(),
): void {
  const rows = week[day];
  if (!rows) return;
  if (!open) {
    if (rows.length > 0) cache.set(day, cloneRows(rows));
    rows.splice(0, rows.length);
    return;
  }
  if (rows.length > 0) return;
  const kept = cache.get(day);
  rows.push(...(kept && kept.length > 0 ? cloneRows(kept) : [{ ...DEFAULT_ROW }]));
}

const DAY_MINUTES = 1440;

/** Os turnos do dia como o `opening-hours` os lê; null se alguma hora for inválida. */
function dayShifts(rows: readonly ShiftRow[], weekday: number): Shift[] | null {
  const shifts: Shift[] = [];
  for (const row of rows) {
    const opensAt = toMinutes(row.opens);
    const closesAt = toMinutes(row.closes);
    if (opensAt === null || closesAt === null) return null;
    shifts.push({ weekday, opensAt, closesAt });
  }
  return shifts;
}

/** A mensagem de cada dia (índice 0 = domingo), ou null quando o dia está certo. */
export function dayErrors(week: WeekForm): (string | null)[] {
  const own = week.map((rows, day) => {
    const shifts = dayShifts(rows, day);
    if (shifts === null) return { shifts, error: 'Hora inválida' };
    if (shifts.length > MAX_SHIFTS_PER_DAY) {
      return { shifts, error: 'No máximo 3 turnos por dia' };
    }
    const problem = shiftsError(shifts);
    return { shifts, error: problem ? 'Turnos se sobrepõem' : null };
  });
  return own.map((current, day) => {
    if (current.error) return current.error;
    // O turno da noite anterior que passa da meia-noite cobre o começo deste dia.
    const previous = (day + 6) % 7;
    const before = own[previous];
    if (!current.shifts || !before?.shifts || before.error) return null;
    const pair = [...before.shifts, ...current.shifts];
    return shiftsError(pair) === 'overlap'
      ? `Começa antes de fechar o turno de ${WEEKDAYS[previous]}`
      : null;
  });
}

const lengthOf = (shift: Shift): number =>
  shift.closesAt > shift.opensAt
    ? shift.closesAt - shift.opensAt
    : shift.closesAt + DAY_MINUTES - shift.opensAt; // abre = fecha: 24 horas

/** "6 dias abertos · 36,5 h por semana" (24 horas conta 24). */
export function weeklySummary(week: WeekForm): string {
  let days = 0;
  let minutes = 0;
  for (const [weekday, rows] of week.entries()) {
    if (rows.length === 0) continue;
    days += 1;
    for (const shift of dayShifts(rows, weekday) ?? []) minutes += lengthOf(shift);
  }
  if (days === 0) return 'Nenhum dia aberto';
  const hours = String(Math.round((minutes / 60) * 10) / 10).replace('.', ',');
  return `${days} ${days === 1 ? 'dia aberto' : 'dias abertos'} · ${hours} h por semana`;
}

export interface TimelineBar {
  left: number; // % da largura
  width: number;
}

const TIMELINE_START = 6 * 60; // a linha do tempo vai de 06:00 às 06:00 do dia seguinte

/** As barras do dia na linha do tempo; o que cai antes das 06:00 é cortado (é só decoração). */
export function timelineBars(rows: readonly ShiftRow[]): TimelineBar[] {
  const bars: TimelineBar[] = [];
  for (const row of rows) {
    const shift = dayShifts([row], 0)?.[0];
    if (!shift) continue;
    const start = Math.max(shift.opensAt, TIMELINE_START);
    const end = Math.min(shift.opensAt + lengthOf(shift), TIMELINE_START + DAY_MINUTES);
    if (end <= start) continue;
    bars.push({
      left: ((start - TIMELINE_START) / DAY_MINUTES) * 100,
      width: ((end - start) / DAY_MINUTES) * 100,
    });
  }
  return bars;
}

export type TemplateId = 'dinner' | 'lunch-dinner';
/** A escolha do estado vazio: um modelo ou a semana em branco. */
export type EmptyChoice = TemplateId | 'blank';

export const TEMPLATES: readonly {
  id: TemplateId;
  label: string;
  description: string;
  days: readonly number[]; // 0 = domingo
  rows: readonly ShiftRow[];
}[] = [
  {
    id: 'dinner',
    label: 'Só jantar',
    description: 'Terça a domingo, 18:00 às 23:30',
    days: [2, 3, 4, 5, 6, 0],
    rows: [{ opens: '18:00', closes: '23:30' }],
  },
  {
    id: 'lunch-dinner',
    label: 'Almoço e jantar',
    description: 'Segunda a sábado, 11:00 às 14:30 e 18:00 às 23:00',
    days: [1, 2, 3, 4, 5, 6],
    rows: [
      { opens: '11:00', closes: '14:30' },
      { opens: '18:00', closes: '23:00' },
    ],
  },
];

/** A semana do modelo; id desconhecido dá a semana vazia. */
export function applyTemplate(id: TemplateId): WeekForm {
  const template = TEMPLATES.find((item) => item.id === id);
  return WEEKDAYS.map((_, day) => (template?.days.includes(day) ? cloneRows(template.rows) : []));
}

/** O dia da semana e o minuto do dia agora, no fuso da loja. */
export function localNow(timeZone: string, now: Date): { weekday: number; minute: number } {
  const { weekday, hour, minute } = zonedParts(now, timeZone);
  return { weekday, minute: hour * 60 + minute };
}

// Critérios de aceite H1–H14 (spec 005, seção 13.1; tarefa 005/T02). 04/12/2026 é sexta; SP é UTC−3.
import { describe, expect, it } from 'vitest';
import { currentShiftEnd, openingState, shiftsError, type Shift } from '../src/index.js';

const SP = 'America/Sao_Paulo';
const FRI = 5;
const SAT = 6;
const SUN = 0;
const h = (hours: number, minutes = 0) => hours * 60 + minutes;
const shift = (weekday: number, opens: number, closes: number): Shift => ({
  weekday,
  opensAt: opens,
  closesAt: closes,
});
const iso = (date: Date | null) => date?.toISOString() ?? null;
const state = (shifts: Shift[], now: string, pausedUntil: string | null = null) =>
  openingState(shifts, SP, new Date(now), pausedUntil ? new Date(pausedUntil) : null);

const FRI_EVENING = [shift(FRI, h(18), h(23, 30))];

describe('openingState', () => {
  it('H1: aberta no meio do turno, fecha no fim dele', () => {
    const s = state(FRI_EVENING, '2026-12-04T20:00-03:00');
    expect(s.open).toBe(true);
    expect(iso(s.closesAt)).toBe('2026-12-05T02:30:00.000Z');
  });

  it('H2: o fim do turno é exclusivo', () => {
    expect(state(FRI_EVENING, '2026-12-04T23:30-03:00').open).toBe(false);
  });

  it('H3: o turno que vira o dia cobre a madrugada', () => {
    const s = state([shift(FRI, h(18), h(2))], '2026-12-05T01:00-03:00');
    expect(s.open).toBe(true);
    expect(iso(s.closesAt)).toBe('2026-12-05T05:00:00.000Z');
  });

  it('H4: fechada, abre no próximo turno', () => {
    const s = state([shift(2, h(18), h(23))], '2026-12-07T10:00-03:00');
    expect(s.open).toBe(false);
    expect(iso(s.opensAt)).toBe('2026-12-08T21:00:00.000Z');
  });

  it('H5: sem turno, fechada e sem previsão', () => {
    const s = state([], '2026-12-04T20:00-03:00');
    expect(s.open).toBe(false);
    expect(s.opensAt).toBeNull();
  });

  it('H6: pausa que acaba antes do turno reabre nela', () => {
    const s = state(FRI_EVENING, '2026-12-04T20:00-03:00', '2026-12-04T21:10-03:00');
    expect(s).toMatchObject({ open: false, paused: true });
    expect(iso(s.opensAt)).toBe('2026-12-05T00:10:00.000Z');
  });

  it('H6b: pausa até o fim do turno reabre no próximo turno', () => {
    const s = state(FRI_EVENING, '2026-12-04T20:00-03:00', '2026-12-04T23:30-03:00');
    expect(s).toMatchObject({ open: false, paused: true });
    expect(iso(s.opensAt)).toBe('2026-12-11T21:00:00.000Z');
  });

  it('H7: pausa no passado não conta', () => {
    const s = state(FRI_EVENING, '2026-12-04T20:00-03:00', '2026-12-04T19:00-03:00');
    expect(s.open).toBe(true);
  });

  it('H10: respeita o fuso da loja', () => {
    const s = openingState(FRI_EVENING, 'America/Manaus', new Date('2026-12-04T23:30:00Z'), null);
    expect(s.open).toBe(true);
    expect(iso(s.closesAt)).toBe('2026-12-05T03:30:00.000Z');
  });

  it('H11: entre dois turnos, abre no seguinte', () => {
    const shifts = [shift(FRI, h(11), h(14)), shift(FRI, h(18), h(23))];
    const s = state(shifts, '2026-12-04T15:00-03:00');
    expect(s.open).toBe(false);
    expect(iso(s.opensAt)).toBe('2026-12-04T21:00:00.000Z');
  });

  it('H12: 24 horas, aberta no último minuto do dia', () => {
    const all = [0, 1, 2, 3, 4, 5, 6].map((day) => shift(day, 0, 0));
    expect(state(all, '2026-12-04T23:59:30-03:00').open).toBe(true);
    expect(shiftsError(all)).toBeNull();
  });

  it('H13: o turno de sábado que vira o dia cobre o domingo', () => {
    const s = state([shift(SAT, h(20), h(2))], '2026-12-06T01:00-03:00');
    expect(s.open).toBe(true);
    expect(iso(s.closesAt)).toBe('2026-12-06T05:00:00.000Z');
  });
});

describe('currentShiftEnd', () => {
  it('H9: fora de turno devolve null', () => {
    expect(currentShiftEnd(FRI_EVENING, SP, new Date('2026-12-04T10:00-03:00'))).toBeNull();
  });
});

describe('shiftsError', () => {
  it('H8: sobreposição no mesmo dia', () => {
    expect(shiftsError([shift(FRI, h(18), h(22)), shift(FRI, h(21), h(23))])).toBe('overlap');
  });

  it('H8: o turno que vira o dia sobrepõe o do dia seguinte', () => {
    expect(shiftsError([shift(FRI, h(18), h(2)), shift(SAT, h(1), h(3))])).toBe('overlap');
  });

  it('H8: mais de 3 turnos no dia', () => {
    const four = [h(8), h(11), h(14), h(18)].map((opens) => shift(FRI, opens, opens + 60));
    expect(shiftsError(four)).toBe('too_many');
  });

  it('H8: o turno de sábado que vira o dia sobrepõe o de domingo', () => {
    expect(shiftsError([shift(SAT, h(20), h(2)), shift(SUN, h(1), h(4))])).toBe('overlap');
  });

  it('H8e: turnos separados são válidos', () => {
    expect(shiftsError([shift(FRI, h(11), h(14)), shift(FRI, h(18), h(23))])).toBeNull();
  });

  it('H14: valores fora do intervalo ou não inteiros são inválidos', () => {
    expect(shiftsError([shift(7, h(18), h(23))])).toBe('invalid');
    expect(shiftsError([shift(FRI, 1440, h(23))])).toBe('invalid');
    expect(shiftsError([shift(FRI, 18.5, h(23))])).toBe('invalid');
  });
});

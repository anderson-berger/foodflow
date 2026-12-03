// Até quando vale o esgotado (spec 004, D8; tarefa 004/T06b: B1 a B3b e B4a). Brasília é UTC−3.
import { describe, expect, it } from 'vitest';
import { soldOutUntil } from '../sold-out-until.js';

const until = (now: string) =>
  soldOutUntil(new Date(now), 'next_day', 'America/Sao_Paulo')?.toISOString();

describe('soldOutUntil', () => {
  it('B1: 23:00 vira as 05:00 do dia seguinte', () => {
    expect(until('2026-12-03T02:00:00Z')).toBe('2026-12-03T08:00:00.000Z');
  });

  it('B2: 03:00 vira as 05:00 do mesmo dia', () => {
    expect(until('2026-12-03T06:00:00Z')).toBe('2026-12-03T08:00:00.000Z');
  });

  it('B3: 05:00 em ponto vira as 05:00 do dia seguinte', () => {
    expect(until('2026-12-03T08:00:00Z')).toBe('2026-12-04T08:00:00.000Z');
  });

  it('B3b: 04:59:59 ainda vira as 05:00 do mesmo dia', () => {
    expect(until('2026-12-03T07:59:59Z')).toBe('2026-12-03T08:00:00.000Z');
  });

  it('B4a: no modo manual não há fim', () => {
    expect(
      soldOutUntil(new Date('2026-12-03T02:00:00Z'), 'manual', 'America/Sao_Paulo'),
    ).toBeNull();
  });
});

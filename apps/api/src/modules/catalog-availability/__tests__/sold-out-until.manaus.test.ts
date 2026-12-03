// O13 (spec 005): o esgotado next_day usa o fuso do restaurante. Manaus é UTC−4, sem horário de verão.
import { describe, expect, it } from 'vitest';
import { soldOutUntil } from '../sold-out-until.js';

const until = (now: string) =>
  soldOutUntil(new Date(now), 'next_day', 'America/Manaus')?.toISOString();

describe('soldOutUntil em Manaus', () => {
  it('volta às 05:00 locais, que são 09:00Z', () => {
    expect(until('2026-12-03T02:00:00Z')).toBe('2026-12-03T09:00:00.000Z');
  });

  it('09:00Z em ponto já passou: vira o dia seguinte', () => {
    expect(until('2026-12-03T09:00:00Z')).toBe('2026-12-04T09:00:00.000Z');
  });
});

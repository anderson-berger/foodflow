import { describe, expect, it } from 'vitest';
import { sectorPath } from '../modules/pizza-builder/geometry';

describe('sectorPath', () => {
  it('k = 2: o setor 0 vai das 12 h às 6 h pela direita', () => {
    // Sweep 1 = sentido horário.
    expect(sectorPath(0, 2, 40, 50)).toBe('M 50 50 L 50 10 A 40 40 0 0 1 50 90 Z');
    expect(sectorPath(1, 2, 40, 50)).toBe('M 50 50 L 50 90 A 40 40 0 0 1 50 10 Z');
  });

  it('k = 1: um círculo inteiro, em dois arcos', () => {
    expect(sectorPath(0, 1, 40, 50)).toBe('M 50 10 A 40 40 0 0 1 50 90 A 40 40 0 0 1 50 10 Z');
  });

  it('k = 4: o setor 1 começa às 3 h', () => {
    expect(sectorPath(1, 4, 40, 50)).toBe('M 50 50 L 90 50 A 40 40 0 0 1 50 90 Z');
  });

  it('arredonda para duas casas', () => {
    expect(sectorPath(1, 3, 40, 50)).toBe('M 50 50 L 84.64 70 A 40 40 0 0 1 15.36 70 Z');
  });
});

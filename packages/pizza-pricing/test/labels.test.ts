import { describe, expect, it } from 'vitest';
import { flavorShares, fractionLabel, summary } from '../src/labels.js';

const of = (...names: string[]) => names.map((name) => ({ flavorId: name, flavorName: name }));

describe('fractionLabel', () => {
  it.each([
    [1, 'Inteira'],
    [2, '1/2'],
    [3, '1/3'],
    [4, '1/4'],
  ])('k = %i → %s', (k, expected) => {
    expect(fractionLabel(k)).toBe(expected);
  });
});

describe('summary', () => {
  it.each([
    [of('A'), 'A (inteira)'],
    [of('A', 'A'), 'A (inteira)'],
    [of('A', 'A', 'A'), 'A (inteira)'],
    [of('A', 'B'), '1/2 A · 1/2 B'],
    [of('A', 'A', 'B'), '2/3 A · 1/3 B'],
    [of('A', 'B', 'C'), '1/3 A · 1/3 B · 1/3 C'],
    [of('A', 'B', 'C', 'D'), '1/4 A · 1/4 B · 1/4 C · 1/4 D'],
    [of('A', 'B', 'A', 'B'), '1/2 A · 1/2 B'],
    [of('B', 'A', 'A', 'A'), '1/4 B · 3/4 A'],
  ])('%j → %s', (fractions, expected) => {
    expect(summary(fractions)).toBe(expected);
  });
});

describe('flavorShares', () => {
  it('um item por sabor, na ordem da primeira posição, com a soma simplificada', () => {
    expect(flavorShares(of('A', 'B', 'A', 'A'))).toEqual([
      { flavorId: 'A', flavorName: 'A', share: '3/4' },
      { flavorId: 'B', flavorName: 'B', share: '1/4' },
    ]);
  });

  it('um sabor só é a pizza inteira', () => {
    expect(flavorShares(of('A', 'A'))).toEqual([
      { flavorId: 'A', flavorName: 'A', share: 'Inteira' },
    ]);
  });

  it('sem frações, lista vazia', () => {
    expect(flavorShares([])).toEqual([]);
  });
});

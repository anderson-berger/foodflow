import { describe, expect, it } from 'vitest';
import { fractionLabel, partShares, summary } from '../src/labels.js';

const of = (...names: string[]) => names.map((name) => ({ productId: name, productName: name }));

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
  ])('%j → %s', (parts, expected) => {
    expect(summary(parts)).toBe(expected);
  });
});

describe('partShares', () => {
  it('um item por produto, na ordem da primeira posição, com a soma simplificada', () => {
    expect(partShares(of('A', 'B', 'A', 'A'))).toEqual([
      { productId: 'A', productName: 'A', share: '3/4' },
      { productId: 'B', productName: 'B', share: '1/4' },
    ]);
  });

  it('um produto só é o item inteiro', () => {
    expect(partShares(of('A', 'A'))).toEqual([
      { productId: 'A', productName: 'A', share: 'Inteira' },
    ]);
  });

  it('sem partes, lista vazia', () => {
    expect(partShares([])).toEqual([]);
  });
});

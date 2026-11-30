// Dinheiro nas telas do cardápio.
import { describe, expect, it } from 'vitest';
import { formatReais, parseReais } from '../modules/pizza-catalog/money';

describe('parseReais', () => {
  it.each([
    ['49,90', 4990],
    ['49.90', 4990],
    ['49', 4900],
    [' 49,9 ', 4990],
    ['0', 0],
    ['0,05', 5],
    ['10000,00', 1_000_000],
  ])('%j → %i', (text, cents) => {
    expect(parseReais(text)).toBe(cents);
  });

  it.each(['', '   ', '-1', '49,901', 'abc', '49,', ',90', '1.000,00', '10000,01', '4 9'])(
    '%j → null',
    (text) => {
      expect(parseReais(text)).toBeNull();
    },
  );
});

describe('formatReais', () => {
  it.each([
    [4990, '49,90'],
    [0, '0,00'],
    [5, '0,05'],
    [100_000, '1000,00'],
  ])('%i → %s', (cents, text) => {
    expect(formatReais(cents)).toBe(text);
  });

  it.each([0, 1, 99, 4990, 1_000_000])('ida e volta: %i', (cents) => {
    expect(parseReais(formatReais(cents))).toBe(cents);
  });
});

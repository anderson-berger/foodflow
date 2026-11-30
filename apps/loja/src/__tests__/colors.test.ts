import { describe, expect, it } from 'vitest';
import { flavorColor } from '../modules/pizza-builder/colors';

describe('flavorColor', () => {
  it('usa a cor do cadastro', () => {
    expect(flavorColor({ color: '#b45309' }, 3)).toBe('#b45309');
  });

  it.each([
    [0, 1],
    [7, 8],
    [9, 2],
  ])('sem cor no índice %i, usa a reserva %i', (index, slot) => {
    expect(flavorColor({ color: null }, index)).toBe(`var(--ff-flavor-fallback-${slot})`);
  });
});

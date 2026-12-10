import { describe, expect, it } from 'vitest';
import { compareProducts } from '../src/index.js';

const sorted = (items: { featured: boolean; name: string }[]) =>
  [...items].sort(compareProducts).map((item) => item.name);

const p = (name: string, featured = false) => ({ featured, name });

describe('compareProducts', () => {
  it('destaque vem antes de nome', () => {
    expect(sorted([p('Abacaxi'), p('Zebra', true), p('Banana')])).toEqual([
      'Zebra',
      'Abacaxi',
      'Banana',
    ]);
  });

  it('"Água" fica entre "Abacaxi" e "Banana"', () => {
    expect(sorted([p('Banana'), p('Água'), p('Abacaxi')])).toEqual(['Abacaxi', 'Água', 'Banana']);
  });

  it('"açaí" e "Açaí" ficam juntos', () => {
    expect(compareProducts(p('açaí'), p('Açaí'))).toBe(0);
    expect(sorted([p('Açaí'), p('Bacon'), p('açaí')])).toEqual(['Açaí', 'açaí', 'Bacon']);
  });

  it('"Pizza 2" vem antes de "Pizza 10"', () => {
    expect(sorted([p('Pizza 10'), p('Pizza 2')])).toEqual(['Pizza 2', 'Pizza 10']);
  });
});

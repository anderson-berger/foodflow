import { describe, expect, it } from 'vitest';
import { flavorFilters, flavorRows, flavorStatus } from '../modules/pizza-catalog/flavor-list';
import { staffCatalog } from './fixtures';

const catalog = staffCatalog();
const [calabresa, chocolate] = catalog.flavors as [
  (typeof catalog.flavors)[number],
  (typeof catalog.flavors)[number],
];

describe('flavorRows', () => {
  it('"Todas" traz todos, na ordem, com a faixa', () => {
    expect(flavorRows(catalog, 'all').map((r) => [r.flavor.name, r.tierName])).toEqual([
      ['Calabresa', 'Tradicional'],
      ['Chocolate', 'Especial'],
    ]);
  });

  it('filtra por categoria', () => {
    expect(flavorRows(catalog, 'sweet').map((r) => r.flavor.name)).toEqual(['Chocolate']);
    expect(flavorRows(catalog, 'savory').map((r) => r.flavor.name)).toEqual(['Calabresa']);
  });
});

describe('flavorStatus', () => {
  it('À venda', () => {
    expect(flavorStatus(calabresa)).toEqual({ tone: 'success', label: 'À venda' });
  });

  it('Esgotado hoje', () => {
    const soldOut = { ...calabresa, availability: { soldOut: true, until: null } };
    expect(flavorStatus(soldOut)).toEqual({ tone: 'attention', label: 'Esgotado hoje' });
  });

  it('Desativado vale mais que esgotado', () => {
    const off = { ...chocolate, active: false, availability: { soldOut: true, until: null } };
    expect(flavorStatus(off)).toEqual({ tone: 'neutral', label: 'Desativado' });
  });
});

describe('flavorFilters', () => {
  it('conta por categoria', () => {
    expect(flavorFilters(catalog).map((f) => [f.value, f.count])).toEqual([
      ['all', 2],
      ['savory', 1],
      ['sweet', 1],
    ]);
  });

  it('categoria sem sabor não aparece', () => {
    const only = { ...catalog, flavors: [calabresa] };
    expect(flavorFilters(only).map((f) => f.value)).toEqual(['all', 'savory']);
  });
});

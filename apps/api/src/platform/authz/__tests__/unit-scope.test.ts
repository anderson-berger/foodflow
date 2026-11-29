import { describe, expect, it } from 'vitest';
import { filterByUnitScope, inUnitScope } from '../unit-scope.js';

describe('inUnitScope', () => {
  it.each<[string, 'all' | string[], boolean]>([
    ["'all'", 'all', true],
    ['lista que contém o id', ['u2', 'u1'], true],
    ['lista que não contém o id', ['u2'], false],
    ['lista vazia', [], false],
  ])('%s', (_name, unitScope, expected) => {
    expect(inUnitScope({ unitScope }, 'u1')).toBe(expected);
  });
});

describe('filterByUnitScope', () => {
  const units = [{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }];
  const ids = (unitScope: 'all' | string[]) =>
    filterByUnitScope({ unitScope }, units, (unit) => unit.id).map((unit) => unit.id);

  it("com 'all' mantém tudo", () => {
    expect(ids('all')).toEqual(['u1', 'u2', 'u3']);
  });

  it('com lista mantém só o escopo, na ordem original', () => {
    expect(ids(['u3', 'u1', 'u9'])).toEqual(['u1', 'u3']);
  });

  it('com lista vazia não sobra nada', () => {
    expect(ids([])).toEqual([]);
  });
});

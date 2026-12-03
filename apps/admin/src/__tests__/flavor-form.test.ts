// Formulário de sabor (001/T18).
import { describe, expect, it } from 'vitest';
import {
  flavorChanges,
  flavorFormErrors,
  flavorSections,
  toCreateFlavor,
  toFlavorForm,
} from '../modules/pizza-catalog/flavor-form';
import { staffCatalog } from './fixtures';

const catalog = staffCatalog();
const [calabresa, chocolate] = catalog.flavors as [
  (typeof catalog.flavors)[number],
  (typeof catalog.flavors)[number],
];

describe('toFlavorForm', () => {
  it('sem argumento: os valores do novo', () => {
    expect(toFlavorForm()).toEqual({
      name: '',
      description: '',
      category: 'savory',
      tierId: null,
      color: null,
      featured: false,
      sort: 10,
    });
  });

  it('o novo pega a primeira faixa e entra no fim da lista', () => {
    expect(toFlavorForm(undefined, catalog)).toMatchObject({
      tierId: 'tier-tradicional',
      sort: 30,
    });
  });

  it('um sabor sem cor abre com color null', () => {
    expect(toFlavorForm(chocolate)).toEqual({
      name: 'Chocolate',
      description: '',
      category: 'sweet',
      tierId: 'tier-especial',
      color: null,
      featured: false,
      sort: 20,
    });
  });
});

describe('toCreateFlavor', () => {
  it('corta os espaços, e sem cor vai null', () => {
    const values = { ...toFlavorForm(undefined, catalog), name: ' Pepperoni ', description: '  ' };

    expect(toCreateFlavor(values)).toEqual({
      name: 'Pepperoni',
      description: '',
      category: 'savory',
      tierId: 'tier-tradicional',
      color: null,
      featured: false,
      sort: 30,
    });
  });
});

describe('flavorChanges', () => {
  const original = { ...calabresa, version: 4 };
  const changed = (values: Partial<ReturnType<typeof toFlavorForm>>) =>
    flavorChanges(original, { ...toFlavorForm(original), ...values });

  it('só a cor trocada', () => {
    expect(changed({ color: '#b91c1c' })).toEqual({ version: 4, color: '#b91c1c' });
  });

  it('cor apagada vai como null', () => {
    expect(changed({ color: null })).toEqual({ version: 4, color: null });
  });

  it('troca de faixa', () => {
    expect(changed({ tierId: 'tier-especial' })).toEqual({ version: 4, tierId: 'tier-especial' });
  });

  it('nada mudou → null, mesmo com espaços sobrando', () => {
    expect(changed({})).toBeNull();
    expect(changed({ name: ' Calabresa ', description: 'Calabresa e cebola ' })).toBeNull();
  });
});

describe('flavorFormErrors', () => {
  const valid = toFlavorForm(calabresa);

  it('um sabor válido não tem erro, com ou sem cor', () => {
    expect(flavorFormErrors(valid)).toEqual({});
    expect(flavorFormErrors({ ...valid, color: null, description: 'x'.repeat(300) })).toEqual({});
  });

  it.each([
    ['name', { name: '  ' }],
    ['name', { name: 'x'.repeat(61) }],
    ['description', { description: 'x'.repeat(301) }],
    ['tierId', { tierId: null }],
    ['color', { color: '#ABCDEF' }],
    ['sort', { sort: 10_001 }],
    ['sort', { sort: 1.5 }],
    ['sort', { sort: '' as unknown as number }],
  ])('erro só em %s: %j', (field, values) => {
    expect(Object.keys(flavorFormErrors({ ...valid, ...values }))).toEqual([field]);
  });
});

describe('flavorSections', () => {
  it('separa salgadas e doces, com o nome da faixa', () => {
    expect(
      flavorSections(catalog).map((s) => [s.title, s.rows.map((r) => [r.flavor.name, r.tierName])]),
    ).toEqual([
      ['Salgadas', [['Calabresa', 'Tradicional']]],
      ['Doces', [['Chocolate', 'Especial']]],
    ]);
  });

  it('categoria sem sabor não vira seção', () => {
    expect(flavorSections({ ...catalog, flavors: [chocolate] }).map((s) => s.title)).toEqual([
      'Doces',
    ]);
  });
});

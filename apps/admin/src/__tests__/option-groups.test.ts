// Grupos de opções (001/T19).
import { describe, expect, it } from 'vitest';
import {
  groupChanges,
  groupFormErrors,
  groupRuleText,
  toCreateGroup,
  toGroupForm,
} from '../modules/pizza-catalog/option-groups';
import { matrixColumns, priceRowChanges, toPriceRow } from '../modules/pizza-catalog/price-matrix';
import { pizzaSize, staffCatalog } from './fixtures';

const borda = { ...staffCatalog().optionGroups[0]!, version: 5 };

describe('groupRuleText', () => {
  it.each([
    [1, 1, 'Obrigatório · escolha 1'],
    [2, 2, 'Obrigatório · escolha 2'],
    [1, 3, 'Obrigatório · de 1 a 3'],
    [0, 1, 'Opcional · até 1'],
    [0, 3, 'Opcional · até 3'],
  ])('(%i, %i) → %s', (min, max, text) => {
    expect(groupRuleText(min, max)).toBe(text);
  });
});

describe('toGroupForm', () => {
  it('um grupo novo é opcional, de uma escolha, e entra no fim', () => {
    const values = toGroupForm(undefined, [borda]);

    expect(toCreateGroup({ ...values, name: ' Molhos ' })).toEqual({
      name: 'Molhos',
      minSelect: 0,
      maxSelect: 1,
      allowPerFraction: false,
      sort: 20,
    });
  });
});

describe('groupFormErrors', () => {
  const valid = toGroupForm(borda);

  it('um grupo válido não tem erro', () => {
    expect(groupFormErrors(valid)).toEqual({});
  });

  it.each([
    ['name', { name: '  ' }],
    ['name', { name: 'x'.repeat(41) }],
    ['minSelect', { minSelect: 21, maxSelect: 20 }],
    ['maxSelect', { minSelect: 0, maxSelect: 0 }],
    ['maxSelect', { minSelect: 2, maxSelect: 1 }],
    ['minSelect', { minSelect: '' as unknown as number }],
    ['sort', { sort: -1 }],
  ])('erro só em %s: %j', (field, values) => {
    expect(Object.keys(groupFormErrors({ ...valid, ...values }))).toEqual([field]);
  });
});

describe('groupChanges', () => {
  const changed = (values: Partial<ReturnType<typeof toGroupForm>>) =>
    groupChanges(borda, { ...toGroupForm(borda), ...values });

  it('só o nome', () => {
    expect(changed({ name: 'Bordas' })).toEqual({ version: 5, name: 'Bordas' });
  });

  it.each([
    [{ maxSelect: 3 }, { minSelect: 1, maxSelect: 3 }],
    [{ minSelect: 0 }, { minSelect: 0, maxSelect: 1 }],
  ])('%j leva o mínimo e o máximo juntos', (values, expected) => {
    expect(changed(values)).toEqual({ version: 5, ...expected });
  });

  it('escolha por fração, sem o par', () => {
    expect(changed({ allowPerFraction: true })).toEqual({ version: 5, allowPerFraction: true });
  });

  it('nada mudou → null', () => {
    expect(changed({ name: ' Borda ' })).toBeNull();
  });
});

describe('a matriz de preços serve às opções', () => {
  it('o PATCH de uma opção leva o preço do tamanho inativo', () => {
    const catalog = staffCatalog();
    catalog.sizes.push(pizzaSize({ id: 'size-broto', name: 'Broto', active: false }));
    const catupiry = catalog.optionGroups[0]!.items[1]!;
    const inactive = { sizeId: 'size-broto', priceCents: 500 };
    catupiry.prices.push(inactive);
    const columns = matrixColumns(catalog);
    const row = toPriceRow(catupiry, columns);
    row.cells['size-media'] = '9,00';

    expect(priceRowChanges(catupiry, row, columns, 60)).toEqual({
      prices: [
        { sizeId: 'size-media', priceCents: 900 },
        { sizeId: 'size-grande', priceCents: 1000 },
        inactive,
      ],
    });
  });

  it('o nome de uma opção vai até 60 letras', () => {
    const catalog = staffCatalog();
    const catupiry = catalog.optionGroups[0]!.items[1]!;
    const columns = matrixColumns(catalog);
    const named = (length: number) => ({
      ...toPriceRow(catupiry, columns),
      name: 'x'.repeat(length),
    });

    expect(priceRowChanges(catupiry, named(60), columns, 60)).toHaveProperty('name');
    expect(priceRowChanges(catupiry, named(61), columns, 60)).toBeNull();
  });
});

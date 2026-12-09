import { describe, expect, it } from 'vitest';
import { sizeFormErrors, toSizeForm } from '../modules/pizza-catalog/size-form';

describe('sizeFormErrors', () => {
  it('formulário novo com nome preenchido não tem erro', () => {
    expect(sizeFormErrors({ ...toSizeForm(), name: 'Grande' })).toEqual({});
  });

  it('aponta cada campo com problema', () => {
    const errors = sizeFormErrors({
      name: ' ',
      diameterCm: '5',
      slices: '0',
      maxFlavors: 2,
      sort: 'x',
    });
    expect(Object.keys(errors).sort()).toEqual(['diameterCm', 'name', 'slices', 'sort']);
  });

  it('diâmetro vazio vale', () => {
    expect(sizeFormErrors({ ...toSizeForm(), name: 'P', diameterCm: '' })).toEqual({});
  });
});

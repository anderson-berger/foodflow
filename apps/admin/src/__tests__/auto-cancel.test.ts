import { describe, expect, it } from 'vitest';
import { autoCancelLabel } from '../modules/orders/auto-cancel';
import { AUTO_CANCEL_OPTIONS } from '../modules/units/settings-form';

describe('autoCancelLabel', () => {
  it('sem tempo, nunca cancela', () => {
    expect(autoCancelLabel(null)).toBe('Sem resposta: nunca cancela');
  });

  it('usa o rótulo de cada opção', () => {
    for (const option of AUTO_CANCEL_OPTIONS.filter((item) => item.value !== null)) {
      expect(autoCancelLabel(option.value)).toBe(`Sem resposta: cancela em ${option.label}`);
    }
    expect(autoCancelLabel(15)).toBe('Sem resposta: cancela em 15 min');
  });
});

// UiChip e UiSegmented (loja/componentes-base, B8 e B10).
import type { App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UiChip from '../../ui/UiChip.vue';
import UiSegmented from '../../ui/UiSegmented.vue';
import { all, get, mountUi } from '../helpers';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
});

describe('UiChip', () => {
  it('B8: toggle ativo usa aria-pressed', async () => {
    ({ app } = await mountUi(UiChip, { active: true }, { default: 'Bebidas' }));
    expect(get('button').getAttribute('aria-pressed')).toBe('true');
  });

  it('B8: nav ativo usa aria-current', async () => {
    ({ app } = await mountUi(UiChip, { active: true, mode: 'nav' }, { default: 'Doces' }));
    expect(get('button').getAttribute('aria-current')).toBe('true');
    expect(get('button').getAttribute('aria-pressed')).toBeNull();
  });

  it('B8: nav inativo não tem aria-current', async () => {
    ({ app } = await mountUi(UiChip, { mode: 'nav' }, { default: 'Combos' }));
    expect(get('button').getAttribute('aria-current')).toBeNull();
  });
});

describe('UiSegmented', () => {
  const options = [
    { value: 'delivery', label: 'Entrega' },
    { value: 'pickup', label: 'Retirada' },
  ];

  it('B10: é um radiogroup nomeado, com um rádio por opção, e emite o valor', async () => {
    const onUpdate = vi.fn();
    ({ app } = await mountUi(UiSegmented, {
      modelValue: 'delivery',
      options,
      label: 'Como receber',
      'onUpdate:modelValue': onUpdate,
    }));
    expect(get('[role="radiogroup"]').getAttribute('aria-label')).toBe('Como receber');
    const radios = all('input[type="radio"]') as HTMLInputElement[];
    expect(radios).toHaveLength(2);
    expect(radios[0]!.checked).toBe(true);
    radios[1]!.click();
    expect(onUpdate).toHaveBeenCalledWith('pickup');
  });
});

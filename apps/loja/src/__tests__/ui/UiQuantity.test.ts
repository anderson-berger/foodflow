// UiQuantity (loja/componentes-base, B4).
import type { App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UiQuantity from '../../ui/UiQuantity.vue';
import { get, mountUi } from '../helpers';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
});

const button = (name: string) => get(`button[aria-label="${name}"]`) as HTMLButtonElement;

describe('UiQuantity', () => {
  it('B4: desabilita Diminuir no mínimo e tem o grupo nomeado', async () => {
    ({ app } = await mountUi(UiQuantity, { modelValue: 1, label: 'Quantidade de Calabresa' }));
    expect(button('Diminuir').disabled).toBe(true);
    expect(button('Aumentar').disabled).toBe(false);
    expect(get('[role="group"]').getAttribute('aria-label')).toBe('Quantidade de Calabresa');
  });

  it('B4: desabilita Aumentar no máximo', async () => {
    ({ app } = await mountUi(UiQuantity, { modelValue: 50, max: 50, label: 'Quantidade' }));
    expect(button('Aumentar').disabled).toBe(true);
  });

  it('B4: Aumentar em 2 emite 3', async () => {
    const onUpdate = vi.fn();
    ({ app } = await mountUi(UiQuantity, {
      modelValue: 2,
      label: 'Quantidade',
      'onUpdate:modelValue': onUpdate,
    }));
    button('Aumentar').click();
    expect(onUpdate).toHaveBeenCalledWith(3);
  });
});

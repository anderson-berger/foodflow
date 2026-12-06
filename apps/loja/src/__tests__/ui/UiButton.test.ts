// UiButton e UiIconButton (loja/componentes-base, B1 a B3).
import type { App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UiButton from '../../ui/UiButton.vue';
import UiIconButton from '../../ui/UiIconButton.vue';
import { get, mountUi, text } from '../helpers';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
});

describe('UiButton', () => {
  it('B1: loading fica ocupado, desabilitado, mostra "Enviando" e mantém o rótulo escondido', async () => {
    ({ app } = await mountUi(UiButton, { loading: true }, { default: 'Finalizar' }));
    const button = get('button');
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(text(button)).toContain('Enviando');
    const label = get('.ui-button__label', button);
    expect(label.textContent).toBe('Finalizar');
    expect(label.className).toContain('ui-button__hidden');
  });

  it('B2: desabilitado não emite click', async () => {
    const onClick = vi.fn();
    ({ app } = await mountUi(
      UiButton,
      { disabled: true, onClick },
      { default: 'Escolha 1 sabor' },
    ));
    get('button').click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('emite click quando habilitado', async () => {
    const onClick = vi.fn();
    ({ app } = await mountUi(UiButton, { onClick }, { default: 'Adicionar' }));
    get('button').click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('UiIconButton', () => {
  it('B3: o label vira aria-label', async () => {
    ({ app } = await mountUi(UiIconButton, { icon: 'M0 0h24v24H0z', label: 'Aumentar' }));
    expect(get('button').getAttribute('aria-label')).toBe('Aumentar');
  });
});

// UiChoice (loja/componentes-base, B7).
import type { App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UiChoice from '../../ui/UiChoice.vue';
import { get, mountUi, text } from '../helpers';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
});

describe('UiChoice', () => {
  it('B7: esgotado desabilita e diz "Esgotado" no nome acessível', async () => {
    ({ app } = await mountUi(UiChoice, { type: 'checkbox', label: 'Azeitona', soldOut: true }));
    expect((get('input') as HTMLInputElement).disabled).toBe(true);
    expect(text(get('label'))).toContain('Esgotado');
  });

  it('B7: limite atingido e não marcado desabilita e diz "Limite atingido"', async () => {
    ({ app } = await mountUi(UiChoice, {
      type: 'checkbox',
      label: 'Bacon',
      price: '+ R$ 6,00',
      limitReached: true,
    }));
    expect((get('input') as HTMLInputElement).disabled).toBe(true);
    expect(text(get('label'))).toContain('Limite atingido');
    expect(text(get('label'))).not.toContain('R$ 6,00');
  });

  it('F9: o value vai para o input', async () => {
    ({ app } = await mountUi(UiChoice, {
      type: 'radio',
      name: 'n',
      value: 'abc',
      label: 'Centro',
    }));
    expect((get('input') as HTMLInputElement).value).toBe('abc');
  });

  it('B7: marcado fica checked, habilitado mesmo no limite, e emite change ao clicar', async () => {
    const onChange = vi.fn();
    ({ app } = await mountUi(UiChoice, {
      type: 'radio',
      name: 'size',
      label: 'Média',
      checked: true,
      limitReached: true,
      onChange,
    }));
    const input = get('input') as HTMLInputElement;
    expect(input.checked).toBe(true);
    expect(input.disabled).toBe(false);
    const other = await mountUi(UiChoice, { type: 'radio', name: 'x', label: 'Grande', onChange });
    get('input', other.root).click();
    expect(onChange).toHaveBeenCalledTimes(1);
    other.app.unmount();
  });
});

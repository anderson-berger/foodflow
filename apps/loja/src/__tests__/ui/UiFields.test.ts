// UiField e UiTextArea (loja/componentes-base, B5 e B6).
import type { App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import UiField from '../../ui/UiField.vue';
import UiTextArea from '../../ui/UiTextArea.vue';
import { get, mountUi, text } from '../helpers';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
});

const describedBy = (field: HTMLElement) =>
  (field.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id));

describe('UiField', () => {
  it('B5: com erro marca inválido e liga a mensagem, que tem ícone', async () => {
    ({ app } = await mountUi(UiField, {
      modelValue: '',
      label: 'E-mail',
      error: 'E-mail incompleto',
    }));
    const input = get('input');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const target = describedBy(input)[0]!;
    expect(text(target)).toBe('E-mail incompleto');
    expect(target.querySelector('svg, .q-icon')).not.toBeNull();
    expect(get('label').getAttribute('for')).toBe(input.id);
  });

  it('F9: o name vai para o input', async () => {
    ({ app } = await mountUi(UiField, { modelValue: '', label: 'Nome', name: 'name' }));
    expect(get('input').getAttribute('name')).toBe('name');
  });

  it('sem erro não marca inválido', async () => {
    ({ app } = await mountUi(UiField, { modelValue: '', label: 'Nome' }));
    expect(get('input').getAttribute('aria-invalid')).toBeNull();
  });

  it('a dica também fica ligada por aria-describedby', async () => {
    ({ app } = await mountUi(UiField, { modelValue: '', label: 'Telefone', hint: 'Com DDD' }));
    expect(text(describedBy(get('input'))[0]!)).toBe('Com DDD');
  });
});

describe('UiTextArea', () => {
  it('F9: o name vai para o textarea', async () => {
    ({ app } = await mountUi(UiTextArea, {
      modelValue: '',
      label: 'Observação',
      maxlength: 140,
      name: 'notes',
    }));
    expect(get('textarea').getAttribute('name')).toBe('notes');
  });

  it('B6: mostra o contador e o liga por aria-describedby', async () => {
    ({ app } = await mountUi(UiTextArea, {
      modelValue: 'a'.repeat(21),
      label: 'Observação',
      maxlength: 140,
    }));
    const counter = describedBy(get('textarea')).at(-1)!;
    expect(text(counter)).toBe('21/140');
  });
});

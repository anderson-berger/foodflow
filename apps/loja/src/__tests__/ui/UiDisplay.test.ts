// UiPrice (loja/componentes-base, B11), UiBadge e UiStatus.
import type { App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import UiBadge from '../../ui/UiBadge.vue';
import UiPrice from '../../ui/UiPrice.vue';
import UiStatus from '../../ui/UiStatus.vue';
import { get, mountUi, text } from '../helpers';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
});

describe('UiPrice', () => {
  it('B11: "a partir de" antes do valor', async () => {
    ({ app } = await mountUi(UiPrice, { cents: 3990, from: true }));
    expect(text()).toContain('a partir de');
    expect(text()).toContain('R$ 39,90');
    // O espaço entre o "a partir de" e o valor está no DOM (leitor e testes veem o mesmo).
    expect((get('.ui-price').textContent ?? '').replace(/\s/g, ' ')).toBe('a partir de R$ 39,90');
  });

  it('B11: preço antigo riscado, texto para leitor de tela e preço novo', async () => {
    ({ app } = await mountUi(UiPrice, { cents: 3640, oldCents: 4290 }));
    expect(text(get('s'))).toBe('R$ 42,90');
    expect(text(get('.sr-only'))).toBe('de R$ 42,90 por');
    expect(text(get('.ui-price__value'))).toBe('R$ 36,40');
  });
});

describe('UiBadge e UiStatus', () => {
  it('o selo mostra o texto', async () => {
    ({ app } = await mountUi(UiBadge, { kind: 'popular' }, { default: 'Mais pedido' }));
    expect(text()).toBe('Mais pedido');
  });

  it('o status tem o ponto escondido do leitor de tela e o texto', async () => {
    ({ app } = await mountUi(UiStatus, { open: true }, { default: 'Aberto até 23h30' }));
    expect(get('.ui-status__dot').getAttribute('aria-hidden')).toBe('true');
    expect(text()).toBe('Aberto até 23h30');
  });
});

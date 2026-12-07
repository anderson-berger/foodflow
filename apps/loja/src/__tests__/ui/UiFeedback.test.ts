// UiToastHost, UiAlert, UiCartBar e UiEmpty (loja/componentes-camadas, C4 a C7).
import { symRoundedInbox } from '@quasar/extras/material-symbols-rounded';
import { nextTick, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UiAlert from '../../ui/UiAlert.vue';
import UiCartBar from '../../ui/UiCartBar.vue';
import UiEmpty from '../../ui/UiEmpty.vue';
import UiToastHost from '../../ui/UiToastHost.vue';
import { useToast } from '../../ui/toast';
import { all, get, mountUi, text } from '../helpers';

let app: App | undefined;
afterEach(() => {
  useToast().dismiss();
  app?.unmount();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

/** Liga o relógio falso (depois de montar, pois o apoio dos testes espera com o setTimeout real). */
function fakeClock() {
  vi.useFakeTimers();
}

/** Avança o relógio falso e deixa o Vue redesenhar. */
async function advance(ms: number) {
  vi.advanceTimersByTime(ms);
  await nextTick();
}

describe('UiToastHost', () => {
  it('C4: o texto aparece dentro do role="status"; Desfazer chama onAction uma vez e fecha', async () => {
    ({ app } = await mountUi(UiToastHost));
    fakeClock();
    const onAction = vi.fn();
    useToast().show({ message: 'Pizza removida', actionLabel: 'Desfazer', onAction });
    await nextTick();
    const host = get('[role="status"]');
    expect(text(host)).toContain('Pizza removida');
    const undo = all('button', host).find((b) => text(b) === 'Desfazer');
    undo?.click();
    await nextTick();
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(text(host)).toBe('');
  });

  it('C4: o toast some depois do timeout', async () => {
    ({ app } = await mountUi(UiToastHost));
    fakeClock();
    useToast().show({ message: 'Adicionado', timeout: 3000 });
    await nextTick();
    expect(text(get('[role="status"]'))).toContain('Adicionado');
    await advance(2999);
    expect(text(get('[role="status"]'))).toContain('Adicionado');
    await advance(1);
    expect(text(get('[role="status"]'))).toBe('');
  });

  it('o timeout padrão é de 5 segundos', async () => {
    ({ app } = await mountUi(UiToastHost));
    fakeClock();
    useToast().show({ message: 'Adicionado' });
    await advance(4999);
    expect(text(get('[role="status"]'))).toContain('Adicionado');
    await advance(1);
    expect(text(get('[role="status"]'))).toBe('');
  });

  it('C5: o segundo toast substitui o primeiro', async () => {
    ({ app } = await mountUi(UiToastHost));
    fakeClock();
    useToast().show({ message: 'Primeiro' });
    useToast().show({ message: 'Segundo' });
    await nextTick();
    const content = text(get('[role="status"]'));
    expect(content).toContain('Segundo');
    expect(content).not.toContain('Primeiro');
  });

  it('o toast velho não fecha o novo', async () => {
    ({ app } = await mountUi(UiToastHost));
    fakeClock();
    useToast().show({ message: 'Primeiro', timeout: 1000 });
    await advance(800);
    useToast().show({ message: 'Segundo', timeout: 1000 });
    await advance(500);
    expect(text(get('[role="status"]'))).toContain('Segundo');
  });

  it('o contêiner existe vazio quando não há toast', async () => {
    ({ app } = await mountUi(UiToastHost));
    fakeClock();
    expect(get('[role="status"]').getAttribute('aria-live')).toBe('polite');
    expect(text(get('[role="status"]'))).toBe('');
  });
});

describe('UiAlert', () => {
  it('C6: erro é role="alert", com ícone e texto', async () => {
    ({ app } = await mountUi(UiAlert, { kind: 'error' }, { default: 'Não foi possível enviar' }));
    const alert = get('[role="alert"]');
    expect(text(alert)).toBe('Não foi possível enviar');
    expect(alert.querySelector('svg, i')).not.toBeNull();
  });

  it('C6: informação é role="status", com ícone e texto', async () => {
    ({ app } = await mountUi(UiAlert, { kind: 'info' }, { default: 'Entrega em até 50 min' }));
    const alert = get('[role="status"]');
    expect(text(alert)).toBe('Entrega em até 50 min');
    expect(alert.querySelector('svg, i')).not.toBeNull();
  });
});

describe('UiCartBar', () => {
  it('C7: com count 0 não renderiza nada', async () => {
    ({ app } = await mountUi(UiCartBar, { count: 0, totalCents: 0 }));
    expect(all('button')).toHaveLength(0);
  });

  it('C7: com 3 itens, o nome acessível tem rótulo, itens e total', async () => {
    ({ app } = await mountUi(UiCartBar, { count: 3, totalCents: 11270 }));
    const button = get('button');
    expect((button.getAttribute('aria-label') ?? '').replace(/\s/g, ' ')).toBe(
      'Ver carrinho, 3 itens, R$ 112,70',
    );
    expect(text(button)).toContain('3');
    expect(text(button)).toContain('Ver carrinho');
  });

  it('emite click', async () => {
    const onClick = vi.fn();
    ({ app } = await mountUi(UiCartBar, { count: 1, totalCents: 3990, onClick }));
    get('button').click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('UiEmpty', () => {
  it('mostra ícone, título, texto e a ação', async () => {
    ({ app } = await mountUi(
      UiEmpty,
      { icon: symRoundedInbox, title: 'Carrinho vazio', text: 'Escolha uma pizza.' },
      { action: 'Ver cardápio' },
    ));
    expect(get('h3').textContent).toBe('Carrinho vazio');
    expect(text()).toContain('Escolha uma pizza.');
    expect(text()).toContain('Ver cardápio');
  });

  it('o title é h3 sem level e h1 com level 1', async () => {
    ({ app } = await mountUi(UiEmpty, { icon: symRoundedInbox, title: 'Sem level' }));
    expect(get('h3').textContent).toBe('Sem level');
    app.unmount();
    document.body.innerHTML = '';
    ({ app } = await mountUi(UiEmpty, { icon: symRoundedInbox, title: 'Com level', level: 1 }));
    expect(get('h1').textContent).toBe('Com level');
    expect(all('h3')).toHaveLength(0);
  });
});

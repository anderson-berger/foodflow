// UiLayer e o voltar do navegador (loja/componentes-camadas, C8 a C12).
import { Quasar, Screen } from 'quasar';
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import UiLayer from '../../ui/UiLayer.vue';
import { all, get, settle, text } from '../helpers';

let app: App | undefined;
const wide = Screen.lt.md;

beforeEach(() => {
  Screen.lt.md = false;
});
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  Screen.lt.md = wide;
});

/** Monta a camada com um v-model de verdade e devolve o controle dele. */
async function mountLayer(props: { variant?: 'modal' | 'drawer' } = {}, open = true) {
  const model = ref(open);
  const update = vi.fn((value: boolean) => {
    model.value = value;
  });
  const Host = defineComponent({
    render: () =>
      h(
        UiLayer,
        { modelValue: model.value, title: 'Calabresa', 'onUpdate:modelValue': update, ...props },
        { default: () => 'Corpo da camada', footer: () => 'Rodapé da camada' },
      ),
  });
  const root = document.body.appendChild(document.createElement('div'));
  app = createApp(Host).use(Quasar);
  app.mount(root);
  await settle();
  return { model, update };
}

const dialog = () => get('[role="dialog"]');
const closeButton = () => get('button[aria-label="Fechar"]');
const ffLayer = () => (history.state as { ffLayer?: boolean } | null)?.ffLayer;

/** Espera o popstate que o history.back() dispara de forma assíncrona. */
async function waitPopState() {
  await new Promise<void>((resolve) => {
    window.addEventListener('popstate', () => resolve(), { once: true });
    setTimeout(resolve, 200);
  });
  await settle();
}

describe('UiLayer', () => {
  it('C8: tem role="dialog" ligado ao título, corpo e rodapé', async () => {
    await mountLayer();
    const el = dialog();
    const labelledby = el.getAttribute('aria-labelledby') ?? '';
    expect(document.getElementById(labelledby)?.textContent).toBe('Calabresa');
    expect(document.getElementById(labelledby)?.tagName).toBe('H2');
    expect(text(el)).toContain('Corpo da camada');
    expect(text(el)).toContain('Rodapé da camada');
  });

  it('C8: o botão Fechar emite update:modelValue com false', async () => {
    const { update } = await mountLayer();
    closeButton().click();
    await settle();
    expect(update).toHaveBeenCalledWith(false);
  });

  it('fechada não mostra nada', async () => {
    await mountLayer({}, false);
    expect(all('[role="dialog"] button')).toHaveLength(0);
  });

  it('C9: o voltar do navegador fecha a camada', async () => {
    const { update, model } = await mountLayer();
    expect(ffLayer()).toBe(true);
    history.back();
    await waitPopState();
    expect(update).toHaveBeenCalledWith(false);
    expect(model.value).toBe(false);
  });

  it('C9: abrir e fechar pelo botão 3 vezes não faz o histórico crescer', async () => {
    const { model } = await mountLayer({}, false);
    const initial = history.length;
    const lengths: number[] = [];
    for (let i = 0; i < 3; i++) {
      model.value = true;
      await settle();
      closeButton().click();
      await settle();
      await waitPopState();
      lengths.push(history.length);
    }
    expect(lengths[0]).toBeLessThanOrEqual(initial + 1);
    expect(lengths[2]).toBe(lengths[0]);
    expect(lengths[1]).toBe(lengths[0]);
  });

  it('C10: fechada pelo botão, não deixa ffLayer e o popstate seguinte não faz nada', async () => {
    const { update, model } = await mountLayer();
    closeButton().click();
    await settle();
    await waitPopState();
    expect(ffLayer()).not.toBe(true);
    update.mockClear();
    window.dispatchEvent(new PopStateEvent('popstate'));
    await settle();
    expect(update).not.toHaveBeenCalled();
    expect(model.value).toBe(false);
  });

  it('o voltar preserva as chaves do histórico que já existiam', async () => {
    history.replaceState({ position: 4, current: '/x' }, '');
    await mountLayer();
    expect(history.state).toMatchObject({ position: 4, current: '/x', ffLayer: true });
  });
});

describe('UiLayer arrastando a alça', () => {
  beforeEach(() => {
    Screen.lt.md = true;
  });

  const grip = () => get('.ui-layer__grip');

  function pointer(type: string, y: number) {
    const event = new MouseEvent(type, { clientY: y, bubbles: true });
    Object.assign(event, { pointerId: 1 });
    grip().dispatchEvent(event);
  }

  it('C11: arrasto de 120 px fecha', async () => {
    const { update } = await mountLayer();
    pointer('pointerdown', 100);
    pointer('pointermove', 220);
    await nextTick();
    pointer('pointerup', 220);
    await settle();
    expect(update).toHaveBeenCalledWith(false);
  });

  it('C11: arrasto de 40 px continua aberto', async () => {
    const { update, model } = await mountLayer();
    pointer('pointerdown', 100);
    pointer('pointermove', 140);
    await nextTick();
    pointer('pointerup', 140);
    await settle();
    expect(update).not.toHaveBeenCalled();
    expect(model.value).toBe(true);
  });
});

describe('UiLayer por tamanho de tela', () => {
  it('C12: abaixo de 1024 px é bottom sheet, com a alça', async () => {
    Screen.lt.md = true;
    await mountLayer();
    expect(dialog().querySelector('.q-dialog__inner--bottom')).not.toBeNull();
    expect(dialog().querySelector('.ui-layer__grip')).not.toBeNull();
  });

  it('C12: a partir de 1024 px, o drawer fica à direita, sem alça', async () => {
    await mountLayer({ variant: 'drawer' });
    expect(dialog().querySelector('.q-dialog__inner--right')).not.toBeNull();
    expect(dialog().querySelector('.ui-layer__grip')).toBeNull();
  });

  it('C12: a partir de 1024 px, o modal fica centrado', async () => {
    await mountLayer();
    expect(dialog().querySelector('.q-dialog__inner--standard')).not.toBeNull();
  });
});

// @vitest-environment happy-dom
// A barra de salvar sempre à vista numa tela real: Pagamento (spec 019, decisão 194).
import { Quasar } from 'quasar';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, h, nextTick, reactive, ref, type App } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import PaymentTab from '../modules/units/tabs/PaymentTab.vue';
import { NO_SETTINGS, toSettingsForm } from '../modules/units/settings-form';
import type { UnitOperationState } from '../modules/units/useUnitOperation';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  app = undefined;
});

async function mountPayment() {
  const settings = { ...NO_SETTINGS, version: 1 };
  const form = reactive(toSettingsForm(settings));
  const state = {
    operation: ref({ settings, neighborhoods: [] }),
    form,
    preview: ref(''),
    saving: ref(false),
    canManage: ref(true),
    saveSettings: () => Promise.resolve(true),
    previewPix: () => Promise.resolve(),
  } as unknown as UnitOperationState;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: {} }],
  });
  await router.push('/');
  const root = document.body.appendChild(document.createElement('div'));
  app = createApp({ render: () => h(PaymentTab, { unitId: 'u1', state }) })
    .use(Quasar)
    .use(router);
  app.mount(root);
  await nextTick();
  return { root, form };
}

const bar = (root: HTMLElement) => root.querySelector('.ff-savebar') as HTMLElement;
const barText = (root: HTMLElement) => bar(root).querySelector('[role="status"]')?.textContent;
const barButtons = (root: HTMLElement) => [...bar(root).querySelectorAll('button')];

describe('barra de salvar em Pagamento', () => {
  it('abre com "Tudo salvo" e desabilitada; mudar habilita; Descartar volta', async () => {
    const { root, form } = await mountPayment();
    expect(barText(root)).toBe('Tudo salvo');
    expect(barButtons(root).map((b) => b.disabled)).toEqual([true, true]);

    form.payments.cash = !form.payments.cash;
    await nextTick();
    expect(barText(root)).toBe('Alterações não salvas');
    expect(barButtons(root).map((b) => b.disabled)).toEqual([false, false]);

    barButtons(root)[0]!.click();
    await nextTick();
    expect(barText(root)).toBe('Tudo salvo');
    expect(barButtons(root).map((b) => b.disabled)).toEqual([true, true]);
  });
});

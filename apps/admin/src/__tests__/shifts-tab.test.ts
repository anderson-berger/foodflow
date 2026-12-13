// @vitest-environment happy-dom
// A tela de Horários montada: estado vazio, modelo sem salvar, erro inline e toggle (spec 024a).
import type { Shift } from '@foodflow/contracts';
import { createPinia, setActivePinia } from 'pinia';
import { Quasar } from 'quasar';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref, type App } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import ShiftsTab from '../modules/units/tabs/ShiftsTab.vue';
import type { UnitOperationState } from '../modules/units/useUnitOperation';

vi.mock('../boot/api', () => import('./api-mock'));

let app: App | undefined;
beforeEach(() => setActivePinia(createPinia()));
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  app = undefined;
});

async function mountTab(shifts: Shift[]) {
  const state = {
    operation: ref({ shifts, status: { timeZone: 'America/Sao_Paulo' } }),
    saving: ref(false),
    error: ref(null),
    canManage: ref(true),
    save: vi.fn(() => Promise.resolve(true)),
  } as unknown as UnitOperationState;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: {} }],
  });
  await router.push('/');
  const root = document.body.appendChild(document.createElement('div'));
  app = createApp({ render: () => h(ShiftsTab, { unitId: 'u1', state }) })
    .use(Quasar)
    .use(router);
  app.mount(root);
  await nextTick();
  return root;
}

const button = (root: HTMLElement, label: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(label));
const barText = (root: HTMLElement) =>
  root.querySelector('.ff-savebar [role="status"]')?.textContent;

describe('ShiftsTab', () => {
  it('sem turno: estado vazio; Continuar preenche sem salvar; Descartar volta ao vazio', async () => {
    const root = await mountTab([]);
    expect(root.textContent).toContain('Sua loja ainda não tem horário');
    expect(barText(root)).toBe('Tudo salvo');

    button(root, 'Continuar com este modelo')!.click();
    await nextTick();
    expect(root.textContent).toContain('Semana padrão');
    expect(root.textContent).toContain('6 dias abertos · 33 h por semana');
    expect(barText(root)).toBe('Alterações não salvas');

    button(root, 'Descartar')!.click();
    await nextTick();
    expect(root.textContent).toContain('Sua loja ainda não tem horário');
  });

  it('sexta 18:00–00:30 mostra "+1 dia"; sábado 00:00–02:00 mostra o erro inline', async () => {
    const root = await mountTab([
      { weekday: 5, opensAt: 1080, closesAt: 30 },
      { weekday: 6, opensAt: 0, closesAt: 120 },
    ]);
    expect(root.textContent).toContain('+1 dia');
    const saturday = root.querySelector('[aria-label="sábado"]')!;
    expect(saturday.textContent).toContain('Começa antes de fechar o turno de sexta');
  });

  it('o toggle desliga o dia e religa devolvendo os turnos', async () => {
    const root = await mountTab([{ weekday: 3, opensAt: 660, closesAt: 900 }]);
    const wednesday = () => root.querySelector('[aria-label="quarta"]') as HTMLElement;
    const toggle = () => wednesday().querySelector<HTMLElement>('[role="switch"]')!;
    expect(toggle().getAttribute('aria-label')).toBe('Fechar quarta');

    toggle().click();
    await nextTick();
    expect(wednesday().textContent).toContain('Fechado o dia todo');
    expect(toggle().getAttribute('aria-label')).toBe('Abrir quarta');

    toggle().click();
    await nextTick();
    expect(wednesday().querySelectorAll('input[type="time"]')).toHaveLength(2);
    expect((wednesday().querySelector('input[type="time"]') as HTMLInputElement).value).toBe(
      '11:00',
    );
  });
});

// @vitest-environment happy-dom
// Faixa do modo suporte e login com restaurante suspenso (spec 010, S3, S4 e seção 9).
import { Quasar } from 'quasar';
import { createPinia, getActivePinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import SupportBanner from '../components/SupportBanner.vue';
import LoginPage from '../pages/LoginPage.vue';
import { loginErrorMessage } from '../errors';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { apiError, meAs } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

let app: App | undefined;
let router: Router;

beforeEach(() => setActivePinia(createPinia()));

beforeEach(() => vi.resetAllMocks());
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  app = undefined;
});

const settle = async () => {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  }
};

async function open(component: object, url = '/') {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component },
      { path: '/login', component: LoginPage },
    ],
  });
  await router.push(url);
  const root = document.body.appendChild(document.createElement('div'));
  app = createApp({ template: '<router-view />' }).use(Quasar).use(getActivePinia()!).use(router);
  app.mount(root);
  await settle();
  return root;
}

describe('SupportBanner', () => {
  it('aparece só com o papel support', async () => {
    api.me.mockResolvedValue(meAs('support'));
    await useSessionStore().load();
    const root = await open(SupportBanner);
    expect(root.querySelector('[data-test="support-banner"]')).not.toBeNull();
    expect(root.textContent).toContain('Modo suporte');
    expect(root.textContent).toContain('Forno Alto');
  });

  it.each(['owner', 'manager'] as const)('não aparece com %s', async (role) => {
    api.me.mockResolvedValue(meAs(role));
    await useSessionStore().load();
    const root = await open(SupportBanner);
    expect(root.querySelector('[data-test="support-banner"]')).toBeNull();
  });

  it('"Sair do suporte" chama a API, faz logout e vai ao login com o aviso', async () => {
    api.me.mockResolvedValue(meAs('support'));
    api.staffLeaveSupport.mockResolvedValue({ active: false });
    api.logout.mockResolvedValue(undefined);
    const session = useSessionStore();
    await session.load();
    const root = await open(SupportBanner);

    root.querySelector<HTMLElement>('[data-test="support-leave"]')!.click();
    await settle();

    expect(api.staffLeaveSupport).toHaveBeenCalledTimes(1);
    expect(api.logout).toHaveBeenCalledTimes(1);
    expect(session.me).toBeNull();
    expect(router.currentRoute.value.fullPath).toBe('/login?aviso=suporte-encerrado');
    expect(document.body.textContent).toContain('Você saiu do modo suporte.');
  });

  it('se a API falhar, fica na tela, com o erro, sem logout', async () => {
    api.me.mockResolvedValue(meAs('support'));
    api.staffLeaveSupport.mockRejectedValue(apiError(500, 'internal_error'));
    await useSessionStore().load();
    const root = await open(SupportBanner);

    root.querySelector<HTMLElement>('[data-test="support-leave"]')!.click();
    await settle();

    expect(api.logout).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alert"]')).not.toBeNull();
  });
});

describe('login com restaurante suspenso', () => {
  it('tenant_suspended mostra a mensagem do contrato, sem ponto duplicado', () => {
    expect(loginErrorMessage(apiError(403, 'tenant_suspended'))).toBe(
      'Esta conta está suspensa. Fale com o suporte.',
    );
  });

  it('a tela de login mostra a mensagem no lugar do erro de senha', async () => {
    api.login.mockRejectedValue(apiError(403, 'tenant_suspended'));
    const root = await open(LoginPage, '/login');
    const [email, password] = root.querySelectorAll('input');
    for (const [input, value] of [
      [email!, 'dono@forno.test'],
      [password!, 'senha-correta-123'],
    ] as const) {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await nextTick();
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();

    expect(root.textContent).toContain('Esta conta está suspensa. Fale com o suporte.');
    expect(root.textContent).not.toContain('incorretos');
  });
});

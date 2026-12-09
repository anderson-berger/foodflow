// @vitest-environment happy-dom
// Tela "definir senha" (spec 010, 4.3).
import { Quasar } from 'quasar';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import SetPasswordPage from '../pages/SetPasswordPage.vue';
import { api } from './api-mock';
import { apiError } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

const TOKEN = 'a'.repeat(43);
const GOOD = 'senha-nova-123';

let app: App | undefined;
let router: Router;

beforeEach(() => {
  vi.resetAllMocks();
});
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

async function open(url = `/definir-senha?token=${TOKEN}`) {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/definir-senha', component: SetPasswordPage, meta: { public: true } },
      { path: '/login', component: { template: '<div>login</div>' } },
    ],
  });
  await router.push(url);
  const root = document.body.appendChild(document.createElement('div'));
  app = createApp({ template: '<router-view />' }).use(Quasar).use(router);
  app.mount(root);
  await settle();
  return root;
}

async function type(root: HTMLElement, label: string, value: string) {
  const input = [...root.querySelectorAll('label')]
    .find((l) => l.textContent?.includes(label))!
    .querySelector('input')!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await nextTick();
}

const submit = async (root: HTMLElement) => {
  root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  await settle();
};

describe('SetPasswordPage', () => {
  it('link válido mostra o nome e o formulário', async () => {
    api.checkInvite.mockResolvedValue({ name: 'Dona Maria', purpose: 'first_access' });
    const root = await open();

    expect(api.checkInvite).toHaveBeenCalledWith({ token: TOKEN });
    expect(root.textContent).toContain('Olá, Dona Maria. Defina a sua senha.');
    expect(root.textContent).toContain('Mínimo de 10 caracteres');
    expect(root.querySelectorAll('input[type="password"]')).toHaveLength(2);
  });

  it('410 mostra a mensagem e esconde o formulário', async () => {
    api.checkInvite.mockRejectedValue(apiError(410, 'invite_invalid'));
    const root = await open();

    expect(root.textContent).toContain('Este link não vale mais. Peça um novo ao suporte.');
    expect(root.querySelector('form')).toBeNull();
  });

  it('senhas diferentes não chamam a API e mostram o erro no campo', async () => {
    api.checkInvite.mockResolvedValue({ name: 'Dona Maria', purpose: 'first_access' });
    const root = await open();

    await type(root, 'Senha nova', GOOD);
    await type(root, 'Repita a senha', `${GOOD}x`);
    await submit(root);

    expect(api.acceptInvite).not.toHaveBeenCalled();
    expect(root.textContent).toContain('As senhas não são iguais.');
  });

  it('sucesso envia o token e a senha e vai para /login?aviso=senha-definida', async () => {
    api.checkInvite.mockResolvedValue({ name: 'Dona Maria', purpose: 'first_access' });
    api.acceptInvite.mockResolvedValue(undefined);
    const root = await open();

    await type(root, 'Senha nova', GOOD);
    await type(root, 'Repita a senha', GOOD);
    await submit(root);

    expect(api.acceptInvite).toHaveBeenCalledWith({ token: TOKEN, password: GOOD });
    expect(router.currentRoute.value.fullPath).toBe('/login?aviso=senha-definida');
  });

  it('o token sai da URL depois de lido', async () => {
    api.checkInvite.mockResolvedValue({ name: 'Dona Maria', purpose: 'first_access' });
    await open();

    expect(router.currentRoute.value.fullPath).toBe('/definir-senha');
    expect(api.checkInvite).toHaveBeenCalledWith({ token: TOKEN });
  });

  it('sem token na URL mostra o link inválido sem chamar a API', async () => {
    const root = await open('/definir-senha');

    expect(api.checkInvite).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Este link não vale mais.');
  });

  it('429 mostra a mensagem de muitas tentativas', async () => {
    api.checkInvite.mockResolvedValue({ name: 'Dona Maria', purpose: 'first_access' });
    api.acceptInvite.mockRejectedValue(apiError(429, 'too_many_attempts'));
    const root = await open();

    await type(root, 'Senha nova', GOOD);
    await type(root, 'Repita a senha', GOOD);
    await submit(root);

    expect(root.textContent).toContain('Muitas tentativas. Tente de novo em alguns minutos.');
  });

  it('validation_failed no accept mostra a mensagem de senha e mantém o formulário', async () => {
    api.checkInvite.mockResolvedValue({ name: 'Dona Maria', purpose: 'first_access' });
    api.acceptInvite.mockRejectedValue(apiError(400, 'validation_failed'));
    const root = await open();

    await type(root, 'Senha nova', GOOD);
    await type(root, 'Repita a senha', GOOD);
    await submit(root);

    expect(root.textContent).toContain('A senha precisa ter de 10 a 200 caracteres.');
    expect(root.textContent).not.toContain('Este link não vale mais');
    expect(root.querySelector('form')).not.toBeNull();
  });
});

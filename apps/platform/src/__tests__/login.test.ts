// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '../pages/LoginPage.vue';
import { api } from './api-mock';
import { apiError, OPERATOR } from './fixtures';
import { byText, click, hasText, open, settle, type as typeInto, unmount } from './harness';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => vi.resetAllMocks());
afterEach(unmount);

const fill = async (root: HTMLElement) => {
  await typeInto(root, 'E-mail', 'op@foodflow.test');
  await typeInto(root, 'Senha', 'segredo-123');
};
const submit = (root: HTMLElement) => click(byText(root, 'button', 'Entrar'));

describe('login', () => {
  it('invalid_credentials mostra "E-mail ou senha incorretos"', async () => {
    api.login.mockRejectedValue(apiError(401, 'invalid_credentials'));
    const { root } = await open(LoginPage, '/login', '/login');

    await fill(root);
    await submit(root);

    expect(hasText(root, 'E-mail ou senha incorretos.')).toBe(true);
    expect(api.platformMe).not.toHaveBeenCalled();
  });

  it('entra e vai para a lista', async () => {
    api.login.mockResolvedValue({ account: OPERATOR, memberships: [] });
    api.platformMe.mockResolvedValue({ account: OPERATOR });
    const { root, router } = await open(LoginPage, '/login', '/login', [{ path: '/restaurantes' }]);

    await fill(root);
    await submit(root);
    await settle();

    expect(api.login).toHaveBeenCalledWith({ email: 'op@foodflow.test', password: 'segredo-123' });
    expect(router.currentRoute.value.path).toBe('/restaurantes');
  });

  it('sessão expirada aparece como aviso', async () => {
    const { root } = await open(LoginPage, '/login?aviso=sessao-expirada', '/login');

    expect(hasText(root, 'Sessão expirada. Entre de novo.')).toBe(true);
  });
});

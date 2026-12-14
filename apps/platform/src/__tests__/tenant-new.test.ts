// @vitest-environment happy-dom
import { BRAND } from '@foodflow/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TenantNewPage from '../pages/TenantNewPage.vue';
import { api } from './api-mock';
import { apiError, INVITE_URL, invite, tenant } from './fixtures';
import { byText, click, hasText, open, type as typeInto, unmount, valueOf } from './harness';

vi.mock('../boot/api', () => import('./api-mock'));

const writeText = vi.fn().mockResolvedValue(undefined);

beforeEach(() => {
  vi.resetAllMocks();
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  api.listTenants.mockResolvedValue({ items: [tenant()], total: 1, page: 1, pageSize: 1 });
});
afterEach(unmount);

async function fillAll(root: HTMLElement) {
  await typeInto(root, 'Nome do restaurante', 'Pizzaria do Zé');
  await typeInto(root, 'Nome do dono', 'José');
  await typeInto(root, 'E-mail do dono', 'ze@pizza.test');
}
const submit = (root: HTMLElement) => click(root.querySelector('[data-test="submit"]'));

describe('cadastro', () => {
  it('sugere o slug do nome e mostra o endereço ao vivo, com o domínio da lista', async () => {
    const { root } = await open(TenantNewPage, '/restaurantes/novo');

    await typeInto(root, 'Nome do restaurante', 'Pizzaria do Zé');

    expect(valueOf(root, 'Endereço (slug)')).toBe('pizzaria-do-ze');
    expect(root.querySelector('[data-test="address"]')?.textContent).toBe(
      'pizzaria-do-ze.loja.localhost:9002',
    );
  });

  it('depois de editar o slug, o nome não o muda mais', async () => {
    const { root } = await open(TenantNewPage, '/restaurantes/novo');

    await typeInto(root, 'Endereço (slug)', 'meu-slug');
    await typeInto(root, 'Nome do restaurante', 'Outro Nome');

    expect(valueOf(root, 'Endereço (slug)')).toBe('meu-slug');
  });

  it('slug reservado avisa antes de enviar', async () => {
    const { root } = await open(TenantNewPage, '/restaurantes/novo');

    await fillAll(root);
    await typeInto(root, 'Endereço (slug)', 'admin');
    await submit(root);

    expect(hasText(root, 'Este endereço é reservado. Escolha outro.')).toBe(true);
    expect(api.createTenant).not.toHaveBeenCalled();
  });

  it('campos vazios mostram os erros e não enviam', async () => {
    const { root } = await open(TenantNewPage, '/restaurantes/novo');

    await submit(root);

    expect(hasText(root, 'Informe o nome (de 2 a 80 letras).')).toBe(true);
    expect(hasText(root, 'Informe um e-mail válido.')).toBe(true);
    expect(api.createTenant).not.toHaveBeenCalled();
  });

  it('slug_taken aparece no campo do slug', async () => {
    api.createTenant.mockRejectedValue(apiError(409, 'slug_taken'));
    const { root } = await open(TenantNewPage, '/restaurantes/novo');

    await fillAll(root);
    await submit(root);

    expect(hasText(root, 'Este endereço já está em uso. Escolha outro.')).toBe(true);
    expect(root.querySelector('[data-test="invite-box"]')).toBeNull();
  });

  it('envia o contrato certo (plano e observações vazios viram null)', async () => {
    api.createTenant.mockResolvedValue({ tenant: tenant(), invite: null });
    const { root } = await open(TenantNewPage, '/restaurantes/novo');

    await fillAll(root);
    await submit(root);

    expect(api.createTenant).toHaveBeenCalledWith({
      name: 'Pizzaria do Zé',
      slug: 'pizzaria-do-ze',
      plan: null,
      storeModel: 'standard',
      notes: null,
      ownerName: 'José',
      ownerEmail: 'ze@pizza.test',
    });
  });

  it('sucesso com convite: link, copiar link e copiar mensagem', async () => {
    api.createTenant.mockResolvedValue({ tenant: tenant(), invite: invite() });
    const { root } = await open(TenantNewPage, '/restaurantes/novo');

    await fillAll(root);
    await submit(root);

    expect(
      root.querySelector<HTMLInputElement>('[data-test="invite-url"] input, input')?.value,
    ).toBe(INVITE_URL);
    await click(byText(root, 'button', 'Copiar link'));
    expect(writeText).toHaveBeenLastCalledWith(INVITE_URL);
    expect(hasText(root, 'Link copiado')).toBe(true);

    await click(byText(root, 'button', 'Copiar mensagem'));
    expect(writeText).toHaveBeenLastCalledWith(
      `Olá, José! Seu acesso ao ${BRAND.name} está pronto. Defina a sua senha por este link (vale 72 horas): ${INVITE_URL}`,
    );
  });

  it('o link não vai para o localStorage', async () => {
    api.createTenant.mockResolvedValue({ tenant: tenant(), invite: invite() });
    const { root } = await open(TenantNewPage, '/restaurantes/novo');

    await fillAll(root);
    await submit(root);

    expect(JSON.stringify({ ...localStorage })).not.toContain('token=');
    expect(localStorage.length).toBe(0);
  });

  it('sucesso sem convite: o dono já tem acesso', async () => {
    api.createTenant.mockResolvedValue({ tenant: tenant(), invite: null });
    const { root } = await open(TenantNewPage, '/restaurantes/novo');

    await fillAll(root);
    await submit(root);

    expect(hasText(root, 'O dono já tem acesso. Ele entra com a senha de sempre.')).toBe(true);
    expect(root.querySelector('[data-test="invite-box"]')).toBeNull();
  });
});

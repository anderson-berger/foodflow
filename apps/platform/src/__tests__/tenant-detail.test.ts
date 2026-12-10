// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TenantDetailPage from '../pages/TenantDetailPage.vue';
import { api } from './api-mock';
import { apiError, detail, invite, tenant } from './fixtures';
import { byText, click, hasText, open, type as typeInto, unmount } from './harness';

vi.mock('../boot/api', () => import('./api-mock'));

const ID = '0198a227-dd5a-7f50-8e7d-ff8cacfb1151';

beforeEach(() => vi.resetAllMocks());
afterEach(unmount);

const openDetail = () => open(TenantDetailPage, `/restaurantes/${ID}`, '/restaurantes/:id');
// O diálogo do Quasar fica fora do root, direto no body.
const confirmButton = () => document.body.querySelector('[data-test="confirm"]');

describe('detalhe', () => {
  it('mostra dados, dono e auditoria em português', async () => {
    api.getTenant.mockResolvedValue(
      detail({
        notes: 'Cliente piloto',
        audit: [
          {
            id: 'e1',
            action: 'tenant.suspend',
            operatorName: 'Ana Operadora',
            details: {},
            at: '2026-12-09T15:00:00.000Z',
          },
        ],
      }),
    );
    const { root } = await openDetail();

    expect(hasText(root, 'Forno Alto')).toBe(true);
    expect(hasText(root, 'Cliente piloto')).toBe(true);
    expect(hasText(root, 'maria@forno.test')).toBe(true);
    expect(hasText(root, 'Suspendeu o restaurante')).toBe(true);
    expect(hasText(root, 'Ana Operadora')).toBe(true);
  });

  it('o cartão Situação traz os números e os operadores do suporte', async () => {
    api.getTenant.mockResolvedValue(
      detail({
        situation: {
          lastOrderAt: null,
          ordersThisMonth: 7,
          autoCancelledThisMonth: 2,
          failures7d: 1,
          ownerAccess: 'pending',
          activeSupport: [
            { accountId: 'x', name: 'Ana Operadora' },
            { accountId: 'y', name: 'Beto Suporte' },
          ],
        },
      }),
    );
    const { root } = await openDetail();

    const card = root.querySelector('[data-test="situation"]')!;
    expect(card.textContent).toContain('nunca');
    expect(card.textContent).toContain('Pedidos no mês');
    expect(card.textContent).toContain('Acesso pendente');
    expect(root.querySelector('[data-test="support-names"]')!.textContent).toBe(
      'Ana Operadora, Beto Suporte',
    );
  });

  it('editar envia só o contrato do PATCH e recarrega', async () => {
    api.getTenant.mockResolvedValue(detail());
    api.updateTenant.mockResolvedValue(tenant({ name: 'Forno Alto 2' }));
    const { root } = await openDetail();

    await click(root.querySelector('[data-test="edit"]'));
    await typeInto(root, 'Nome', 'Forno Alto 2');
    await click(root.querySelector('[data-test="save"]'));

    expect(api.updateTenant).toHaveBeenCalledWith(ID, {
      name: 'Forno Alto 2',
      plan: 'Básico',
      storeModel: 'standard',
      notes: null,
    });
    expect(api.getTenant).toHaveBeenCalledTimes(2);
  });

  it('suspender pede confirmação e diz o efeito', async () => {
    api.getTenant.mockResolvedValue(detail());
    api.suspendTenant.mockResolvedValue(tenant({ status: 'suspended' }));
    const { root } = await openDetail();

    await click(root.querySelector('[data-test="status-action"]'));

    expect(api.suspendTenant).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      'A loja sai do ar e a equipe perde o acesso ao admin.',
    );

    await click(confirmButton());
    expect(api.suspendTenant).toHaveBeenCalledWith(ID);
  });

  it('suspenso: o botão é "Reativar", também com confirmação', async () => {
    api.getTenant.mockResolvedValue(detail({ status: 'suspended' }));
    api.reactivateTenant.mockResolvedValue(tenant());
    const { root } = await openDetail();

    expect(hasText(root, 'Suspenso')).toBe(true);
    await click(root.querySelector('[data-test="status-action"]'));
    expect(api.reactivateTenant).not.toHaveBeenCalled();

    await click(confirmButton());
    expect(api.reactivateTenant).toHaveBeenCalledWith(ID);
  });

  it('gerar link do dono mostra a caixa de link e mensagem', async () => {
    api.getTenant.mockResolvedValue(detail());
    api.createOwnerInvite.mockResolvedValue(invite({ purpose: 'password_reset' }));
    const { root } = await openDetail();

    expect(root.querySelector('[data-test="invite-box"]')).toBeNull();
    await click(root.querySelector('[data-test="generate-invite"]'));

    expect(api.createOwnerInvite).toHaveBeenCalledWith(ID);
    expect(root.querySelector('[data-test="invite-box"]')).not.toBeNull();
    expect(hasText(root, 'Redefinição de senha')).toBe(true);
    expect(hasText(root, 'Olá, Maria! Segue o link para redefinir a sua senha')).toBe(true);
    expect(byText(root, 'button', 'Copiar mensagem')).not.toBeNull();
  });

  it('suporte: entra, mostra o link do admin e sai', async () => {
    api.getTenant.mockResolvedValueOnce(detail());
    api.enterSupport.mockResolvedValue({ active: true, adminUrl: 'http://localhost:9000' });
    const { root } = await openDetail();

    expect(root.querySelector('[data-test="admin-link"]')).toBeNull();
    api.getTenant.mockResolvedValueOnce(
      detail({ support: { active: true, adminUrl: 'http://localhost:9000' } }),
    );
    await click(root.querySelector('[data-test="support-enter"]'));

    expect(api.enterSupport).toHaveBeenCalledWith(ID);
    expect(hasText(root, 'Você está em modo suporte')).toBe(true);
    expect(root.querySelector('[data-test="admin-link"]')?.getAttribute('href')).toBe(
      'http://localhost:9000',
    );

    api.leaveSupport.mockResolvedValue({ active: false, adminUrl: 'http://localhost:9000' });
    api.getTenant.mockResolvedValueOnce(detail());
    await click(root.querySelector('[data-test="support-leave"]'));

    expect(api.leaveSupport).toHaveBeenCalledWith(ID);
    expect(root.querySelector('[data-test="support-enter"]')).not.toBeNull();
  });

  it('suspenso: o botão de suporte fica desligado e explica', async () => {
    api.getTenant.mockResolvedValue(detail({ status: 'suspended' }));
    const { root } = await openDetail();

    const button = root.querySelector('[data-test="support-enter"]');
    expect(button?.getAttribute('disabled')).not.toBeNull();
    expect(hasText(root, 'Reative o restaurante antes de entrar como suporte')).toBe(true);
  });

  it('already_member mostra a orientação', async () => {
    api.getTenant.mockResolvedValue(detail());
    api.enterSupport.mockRejectedValue(apiError(409, 'already_member'));
    const { root } = await openDetail();

    await click(root.querySelector('[data-test="support-enter"]'));

    expect(
      hasText(root, 'Sua conta já é da equipe deste restaurante. Entre no admin com ela.'),
    ).toBe(true);
  });

  it('erro de carga aparece na tela', async () => {
    api.getTenant.mockRejectedValue(apiError(404, 'not_found'));
    const { root } = await openDetail();

    expect(hasText(root, 'mensagem de not_found.')).toBe(true);
  });
});

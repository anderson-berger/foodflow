// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TenantListPage from '../pages/TenantListPage.vue';
import { api } from './api-mock';
import { apiError, tenant } from './fixtures';
import { hasText, open, type as typeInto, unmount } from './harness';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => vi.resetAllMocks());
afterEach(unmount);

const list = [
  tenant({ id: 'a', slug: 'cap-forno-alto', name: 'Forno Alto' }),
  tenant({
    id: 'b',
    slug: 'cap-ze-pizza',
    name: 'Pizzaria do Zé',
    status: 'suspended',
    plan: null,
  }),
];

describe('lista de restaurantes', () => {
  it('mostra nome, status, plano, modelo e o link da loja', async () => {
    api.listTenants.mockResolvedValue(list);
    const { root } = await open(TenantListPage, '/restaurantes');

    expect(hasText(root, 'Forno Alto')).toBe(true);
    expect(hasText(root, 'Pizzaria do Zé')).toBe(true);
    expect(hasText(root, 'Suspenso')).toBe(true);
    expect(hasText(root, 'Básico')).toBe(true);
    expect(hasText(root, 'Standard')).toBe(true);
    expect(
      root.querySelector('a[href="http://cap-forno-alto.loja.localhost:9002"]'),
    ).not.toBeNull();
  });

  it('mostra os números da situação e os selos', async () => {
    api.listTenants.mockResolvedValue([
      tenant({
        id: 'a',
        name: 'Forno Alto',
        situation: {
          lastOrderAt: null,
          ordersThisMonth: 12,
          autoCancelledThisMonth: 3,
          failures7d: 2,
          ownerAccess: 'pending',
          activeSupport: [{ accountId: 'x', name: 'Ana Operadora' }],
        },
      }),
      tenant({ id: 'b', name: 'Pizzaria do Zé' }),
    ]);
    const { root } = await open(TenantListPage, '/restaurantes');

    expect(hasText(root, 'Último pedido')).toBe(true);
    expect(hasText(root, 'nunca')).toBe(true);
    expect(hasText(root, '12 no mês')).toBe(true);
    expect(hasText(root, '0 no mês')).toBe(true);
    expect(root.querySelectorAll('[data-test="badge-pending"]')).toHaveLength(1);
    expect(root.querySelectorAll('[data-test="badge-support"]')).toHaveLength(1);
    // Maior que zero fica em destaque; zero, não.
    const rows = root.querySelectorAll('tbody tr');
    expect(rows[0]!.querySelector('[data-test="cell-auto-cancelled"]')!.className).toContain(
      'text-negative',
    );
    expect(rows[0]!.querySelector('[data-test="cell-failures"]')!.className).toContain(
      'text-negative',
    );
    expect(rows[1]!.querySelector('[data-test="cell-failures"]')!.className).not.toContain(
      'text-negative',
    );
  });

  it('busca por nome (sem acento) ou slug', async () => {
    api.listTenants.mockResolvedValue(list);
    const { root } = await open(TenantListPage, '/restaurantes');

    await typeInto(root, 'Buscar', 'ze');
    expect(hasText(root, 'Pizzaria do Zé')).toBe(true);
    expect(hasText(root, 'Forno Alto')).toBe(false);

    await typeInto(root, 'Buscar', 'cap-forno');
    expect(hasText(root, 'Forno Alto')).toBe(true);
    expect(hasText(root, 'Pizzaria do Zé')).toBe(false);

    await typeInto(root, 'Buscar', 'nada');
    expect(hasText(root, 'Nenhum restaurante encontrado.')).toBe(true);
  });

  it('erro de carga aparece com "Tentar de novo"', async () => {
    api.listTenants.mockRejectedValue(apiError(500, 'internal_error'));
    const { root } = await open(TenantListPage, '/restaurantes');

    expect(hasText(root, 'mensagem de internal_error.')).toBe(true);
    expect(hasText(root, 'Tentar de novo')).toBe(true);
  });
});

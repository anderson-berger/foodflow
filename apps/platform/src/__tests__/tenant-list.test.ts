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

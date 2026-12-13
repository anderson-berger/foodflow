// @vitest-environment happy-dom
import type { PlatformTenant } from '@foodflow/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TenantListPage from '../pages/TenantListPage.vue';
import { api } from './api-mock';
import { apiError, tenant } from './fixtures';
import { byText, click, hasText, open, settle, type as typeInto, unmount } from './harness';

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

const pageOf = (items: PlatformTenant[], total = items.length, page = 1) => ({
  items,
  total,
  page,
  pageSize: 20,
});
// O campo de busca espera 300 ms antes de buscar.
const debounce = async () => {
  await new Promise((resolve) => setTimeout(resolve, 350));
  await settle();
};

describe('lista de restaurantes', () => {
  it('mostra nome, status, plano, modelo e o link da loja', async () => {
    api.listTenants.mockResolvedValue(pageOf(list));
    const { root } = await open(TenantListPage, '/restaurantes');

    expect(api.listTenants).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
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
    api.listTenants.mockResolvedValue(
      pageOf([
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
      ]),
    );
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

  it('a busca vai para o servidor, volta à página 1 e fica na URL', async () => {
    api.listTenants.mockResolvedValue(pageOf(list, 45, 2));
    const { root, router } = await open(TenantListPage, '/restaurantes?page=2', '/restaurantes');
    expect(api.listTenants).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });

    api.listTenants.mockResolvedValue(pageOf([list[1]!]));
    await typeInto(root, 'Buscar', ' Zé ');
    await debounce();

    expect(api.listTenants).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, q: 'Zé' });
    expect(router.currentRoute.value.query).toEqual({ q: 'Zé' });
    expect(hasText(root, 'Pizzaria do Zé')).toBe(true);
    expect(hasText(root, 'Forno Alto')).toBe(false);

    api.listTenants.mockResolvedValue(pageOf([]));
    await typeInto(root, 'Buscar', 'nada');
    await debounce();
    expect(hasText(root, 'Nenhum restaurante encontrado.')).toBe(true);
    expect(root.querySelector('[data-test="pager"]')).toBeNull();
  });

  it('pagina pelo total do servidor e mostra a faixa', async () => {
    api.listTenants.mockResolvedValue(pageOf(list, 45));
    const { root, router } = await open(TenantListPage, '/restaurantes?q=forno', '/restaurantes');

    expect(api.listTenants).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, q: 'forno' });
    expect(root.querySelector('[data-test="range"]')!.textContent).toBe('1–2 de 45 restaurantes');
    // 45 em páginas de 20: três páginas.
    expect(byText(root, '.q-pagination button', '3')).not.toBeNull();
    expect(byText(root, '.q-pagination button', '4')).toBeNull();

    api.listTenants.mockResolvedValue(pageOf(list, 45, 3));
    await click(byText(root, '.q-pagination button', '3'));

    expect(router.currentRoute.value.query).toEqual({ q: 'forno', page: '3' });
    expect(api.listTenants).toHaveBeenLastCalledWith({ page: 3, pageSize: 20, q: 'forno' });
    expect(root.querySelector('[data-test="range"]')!.textContent).toBe('41–42 de 45 restaurantes');
  });

  it('página além da última vai para a última', async () => {
    api.listTenants.mockImplementation(({ page }: { page: number }) =>
      Promise.resolve(page === 9 ? pageOf([], 25, 9) : pageOf(list, 25, page)),
    );
    const { router } = await open(TenantListPage, '/restaurantes?page=9', '/restaurantes');

    expect(router.currentRoute.value.query).toEqual({ page: '2' });
    expect(api.listTenants).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });
  });

  it('erro de carga aparece com "Tentar de novo"', async () => {
    api.listTenants.mockRejectedValue(apiError(500, 'internal_error'));
    const { root } = await open(TenantListPage, '/restaurantes');

    expect(hasText(root, 'mensagem de internal_error.')).toBe(true);
    expect(hasText(root, 'Tentar de novo')).toBe(true);
  });
});

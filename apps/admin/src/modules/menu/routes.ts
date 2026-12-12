import type { RouteRecordRaw } from 'vue-router';

export const menuRoutes: RouteRecordRaw[] = [
  {
    path: 'configuracao',
    component: () => import('./pages/ConfigPage.vue'),
    meta: { permission: 'catalog.read' },
  },
  // A tela Disponibilidade hoje saiu (decisão 183, spec 016).
  { path: 'disponibilidade', redirect: '/cardapio/produtos' },
  {
    path: 'produtos',
    component: () => import('./pages/ProductsPage.vue'),
    meta: { permission: 'catalog.read' },
  },
  // Criar é um modal sobre Produtos (spec 017, decisão 192); o endereço antigo leva para ele.
  {
    path: 'produtos/novo',
    redirect: (to) => ({ path: '/cardapio/produtos', query: { ...to.query, novo: '1' } }),
  },
  {
    path: 'produtos/:id',
    component: () => import('./pages/ProductFormPage.vue'),
    meta: { permission: 'catalog.read' },
  },
];

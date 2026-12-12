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
  // Sem catalog.manage não há o que criar; um produto que já existe abre só para leitura.
  {
    path: 'produtos/novo',
    component: () => import('./pages/ProductFormPage.vue'),
    meta: { permission: 'catalog.manage' },
  },
  {
    path: 'produtos/:id',
    component: () => import('./pages/ProductFormPage.vue'),
    meta: { permission: 'catalog.read' },
  },
];

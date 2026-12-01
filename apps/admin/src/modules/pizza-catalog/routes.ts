import type { RouteRecordRaw } from 'vue-router';

export const pizzaCatalogRoutes: RouteRecordRaw[] = [
  {
    path: 'cardapio/pizzas',
    component: () => import('./pages/PizzaCatalogPage.vue'),
    meta: { permission: 'catalog.read' },
  },
];

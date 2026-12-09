import type { RouteRecordRaw } from 'vue-router';

export const productCatalogRoutes: RouteRecordRaw[] = [
  {
    path: 'produtos',
    component: () => import('./pages/ProductCatalogPage.vue'),
    meta: { permission: 'catalog.read' },
  },
];

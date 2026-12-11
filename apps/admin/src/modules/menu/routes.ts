import type { RouteRecordRaw } from 'vue-router';

export const menuRoutes: RouteRecordRaw[] = [
  {
    path: 'configuracao',
    component: () => import('./pages/ConfigPage.vue'),
    meta: { permission: 'catalog.read' },
  },
];

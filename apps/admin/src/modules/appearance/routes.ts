import type { RouteRecordRaw } from 'vue-router';

export const appearanceRoutes: RouteRecordRaw[] = [
  {
    path: 'aparencia',
    component: () => import('./pages/AppearancePage.vue'),
    meta: { permission: 'catalog.read' },
  },
];

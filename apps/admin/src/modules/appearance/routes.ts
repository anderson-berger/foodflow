import type { RouteRecordRaw } from 'vue-router';

export const appearanceRoutes: RouteRecordRaw[] = [
  {
    path: 'loja/aparencia',
    component: () => import('./pages/AppearancePage.vue'),
    meta: { permission: 'catalog.read' },
  },
  { path: 'aparencia', redirect: '/loja/aparencia' },
];

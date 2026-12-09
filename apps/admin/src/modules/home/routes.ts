import type { RouteRecordRaw } from 'vue-router';

export const homeRoutes: RouteRecordRaw[] = [
  // Sem meta.permission: é o destino dos redirecionamentos.
  { path: 'inicio', component: () => import('./pages/HomePage.vue') },
];

import type { RouteRecordRaw } from 'vue-router';
import { unitsRoutes } from '../modules/units/routes';

export const routes: RouteRecordRaw[] = [
  { path: '/login', component: () => import('../pages/LoginPage.vue') },
  { path: '/empresa', component: () => import('../pages/SelectTenantPage.vue') },
  {
    path: '/',
    component: () => import('../layouts/MainLayout.vue'),
    // Cada módulo traz as próprias rotas.
    children: [{ path: '', redirect: '/unidades' }, ...unitsRoutes],
  },
  { path: '/:pathMatch(.*)*', redirect: '/unidades' },
];

import type { RouteRecordRaw } from 'vue-router';
import { appearanceRoutes } from '../modules/appearance/routes';
import { catalogRoutes } from '../modules/catalog/routes';
import { couponsRoutes } from '../modules/coupons/routes';
import { ordersRoutes } from '../modules/orders/routes';
import { homeRoutes } from '../modules/home/routes';
import { unitsRoutes } from '../modules/units/routes';

export const routes: RouteRecordRaw[] = [
  { path: '/login', component: () => import('../pages/LoginPage.vue') },
  {
    path: '/definir-senha',
    component: () => import('../pages/SetPasswordPage.vue'),
    meta: { public: true },
  },
  { path: '/empresa', component: () => import('../pages/SelectTenantPage.vue') },
  {
    path: '/',
    component: () => import('../layouts/MainLayout.vue'),
    // Cada módulo traz as próprias rotas.
    children: [
      { path: '', redirect: '/inicio' },
      ...homeRoutes,
      ...unitsRoutes,
      ...ordersRoutes,
      ...catalogRoutes,
      ...appearanceRoutes,
      ...couponsRoutes,
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/inicio' },
];

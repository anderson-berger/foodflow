import type { RouteRecordRaw } from 'vue-router';
import { appearanceRoutes } from '../modules/appearance/routes';
import { availabilityRoutes } from '../modules/catalog-availability/routes';
import { couponsRoutes } from '../modules/coupons/routes';
import { ordersRoutes } from '../modules/orders/routes';
import { pizzaCatalogRoutes } from '../modules/pizza-catalog/routes';
import { productCatalogRoutes } from '../modules/product-catalog/routes';
import { unitsRoutes } from '../modules/units/routes';

export const routes: RouteRecordRaw[] = [
  { path: '/login', component: () => import('../pages/LoginPage.vue') },
  { path: '/empresa', component: () => import('../pages/SelectTenantPage.vue') },
  {
    path: '/',
    component: () => import('../layouts/MainLayout.vue'),
    // Cada módulo traz as próprias rotas.
    children: [
      { path: '', redirect: '/unidades' },
      ...unitsRoutes,
      ...ordersRoutes,
      ...pizzaCatalogRoutes,
      ...productCatalogRoutes,
      ...availabilityRoutes,
      ...appearanceRoutes,
      ...couponsRoutes,
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/unidades' },
];

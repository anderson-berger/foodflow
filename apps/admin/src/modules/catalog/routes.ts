import type { RouteRecordRaw } from 'vue-router';
import { availabilityRoutes } from '../catalog-availability/routes';
import { pizzaCatalogRoutes } from '../pizza-catalog/routes';
import { productCatalogRoutes } from '../product-catalog/routes';

// Cardápio: uma página com abas; as telas de cada módulo entram como filhas.
export const catalogRoutes: RouteRecordRaw[] = [
  {
    path: 'cardapio',
    component: () => import('./pages/CatalogPage.vue'),
    redirect: '/cardapio/pizzas',
    children: [...pizzaCatalogRoutes, ...productCatalogRoutes, ...availabilityRoutes],
  },
];

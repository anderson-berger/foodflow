import type { RouteRecordRaw } from 'vue-router';
import { availabilityRoutes } from '../catalog-availability/routes';
import { menuRoutes } from '../menu/routes';
import { pizzaCatalogRoutes } from '../pizza-catalog/routes';
import { productCatalogRoutes } from '../product-catalog/routes';

// Cardápio: grupo do menu, sem tela própria; cada módulo entra como filha.
export const catalogRoutes: RouteRecordRaw[] = [
  {
    path: 'cardapio',
    redirect: '/cardapio/pizzas',
    children: [
      ...pizzaCatalogRoutes,
      ...productCatalogRoutes,
      ...availabilityRoutes,
      ...menuRoutes,
    ],
  },
];

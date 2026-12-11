import type { RouteRecordRaw } from 'vue-router';
import { availabilityRoutes } from '../catalog-availability/routes';
import { menuRoutes } from '../menu/routes';
import { pizzaCatalogRoutes } from '../pizza-catalog/routes';

// Cardápio: grupo do menu, sem tela própria; cada módulo entra como filha.
// A rota /cardapio/pizzas e o módulo antigo ficam até a tarefa 11 (013), sem link no menu.
export const catalogRoutes: RouteRecordRaw[] = [
  {
    path: 'cardapio',
    redirect: '/cardapio/produtos',
    children: [...pizzaCatalogRoutes, ...availabilityRoutes, ...menuRoutes],
  },
];

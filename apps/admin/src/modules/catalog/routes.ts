import type { RouteRecordRaw } from 'vue-router';
import { availabilityRoutes } from '../catalog-availability/routes';
import { menuRoutes } from '../menu/routes';

// Cardápio: grupo do menu, sem tela própria; cada módulo entra como filha.
export const catalogRoutes: RouteRecordRaw[] = [
  {
    path: 'cardapio',
    redirect: '/cardapio/produtos',
    children: [...availabilityRoutes, ...menuRoutes],
  },
];

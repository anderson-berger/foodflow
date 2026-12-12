import type { RouteRecordRaw } from 'vue-router';
import { menuRoutes } from '../menu/routes';

// Cardápio: grupo do menu, sem tela própria; cada módulo entra como filha.
export const catalogRoutes: RouteRecordRaw[] = [
  {
    path: 'cardapio',
    redirect: '/cardapio/produtos',
    children: menuRoutes,
  },
];

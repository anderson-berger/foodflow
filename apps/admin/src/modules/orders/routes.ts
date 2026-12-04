import type { RouteRecordRaw } from 'vue-router';

export const ordersRoutes: RouteRecordRaw[] = [
  {
    path: 'pedidos',
    component: () => import('./pages/OrdersPage.vue'),
    meta: { permission: 'orders.read' },
  },
];

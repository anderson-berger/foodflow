import type { RouteRecordRaw } from 'vue-router';

export const availabilityRoutes: RouteRecordRaw[] = [
  {
    path: 'cardapio/disponibilidade',
    component: () => import('./pages/AvailabilityPage.vue'),
    meta: { permission: 'catalog.read' },
  },
];

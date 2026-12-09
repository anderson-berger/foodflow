import type { RouteRecordRaw } from 'vue-router';

export const availabilityRoutes: RouteRecordRaw[] = [
  {
    path: 'disponibilidade',
    component: () => import('./pages/AvailabilityPage.vue'),
    meta: { permission: 'catalog.read' },
  },
];

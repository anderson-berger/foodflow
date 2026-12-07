import type { RouteRecordRaw } from 'vue-router';

export const couponsRoutes: RouteRecordRaw[] = [
  {
    path: 'cupons',
    component: () => import('./pages/CouponsPage.vue'),
    meta: { permission: 'coupons.manage' },
  },
];

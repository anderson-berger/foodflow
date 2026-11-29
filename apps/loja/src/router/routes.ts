import type { RouteRecordRaw } from 'vue-router';

export const routes: RouteRecordRaw[] = [
  { path: '/', component: () => import('../pages/StorePage.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

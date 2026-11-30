import type { RouteRecordRaw } from 'vue-router';

export const routes: RouteRecordRaw[] = [
  { path: '/', component: () => import('../pages/StorePage.vue') },
  { path: '/montar', component: () => import('../modules/pizza-builder/pages/BuilderPage.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

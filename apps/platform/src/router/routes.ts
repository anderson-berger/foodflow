import type { RouteRecordRaw } from 'vue-router';

export const routes: RouteRecordRaw[] = [
  { path: '/login', component: () => import('../pages/LoginPage.vue') },
  {
    path: '/',
    component: () => import('../layouts/MainLayout.vue'),
    children: [
      { path: '', redirect: '/restaurantes' },
      { path: 'restaurantes', component: () => import('../pages/TenantListPage.vue') },
      // Antes do :id, que também casaria com "novo".
      { path: 'restaurantes/novo', component: () => import('../pages/TenantNewPage.vue') },
      { path: 'restaurantes/:id', component: () => import('../pages/TenantDetailPage.vue') },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/restaurantes' },
];

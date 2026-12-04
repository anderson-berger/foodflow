import type { RouteRecordRaw } from 'vue-router';

export const routes: RouteRecordRaw[] = [
  { path: '/', component: () => import('../pages/StorePage.vue') },
  { path: '/montar', component: () => import('../modules/pizza-builder/pages/BuilderPage.vue') },
  { path: '/checkout', component: () => import('../modules/checkout/pages/CheckoutPage.vue') },
  { path: '/pedido', component: () => import('../modules/orders/pages/OrderPage.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

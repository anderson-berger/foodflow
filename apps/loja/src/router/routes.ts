import type { RouteRecordRaw } from 'vue-router';

export const routes: RouteRecordRaw[] = [
  { path: '/', component: () => import('../pages/StorePage.vue') },
  { path: '/montar', component: () => import('../modules/menu-builder/pages/MenuBuilderPage.vue') },
  { path: '/checkout', component: () => import('../modules/checkout/pages/CheckoutPage.vue') },
  { path: '/pedido', component: () => import('../modules/orders/pages/OrderPage.vue') },
  ...(import.meta.env.DEV
    ? [{ path: '/_componentes', component: () => import('../dev/ComponentsPage.vue') }]
    : []),
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

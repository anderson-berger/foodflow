import type { RouteRecordRaw } from 'vue-router';

export const unitsRoutes: RouteRecordRaw[] = [
  // Sem meta.permission: é o destino dos redirecionamentos, e a própria tela trata quem não lê.
  { path: 'loja/unidades', component: () => import('./pages/UnitsListPage.vue') },
  {
    path: 'loja/unidades/nova',
    component: () => import('./pages/UnitFormPage.vue'),
    meta: { permission: 'units.create' },
  },
  {
    path: 'loja/unidades/:id',
    component: () => import('./pages/UnitFormPage.vue'),
    props: true,
    meta: { permission: 'units.update' },
  },
  // URLs antigas: continuam levando à tela certa, com a query (?aba=) preservada.
  { path: 'unidades', redirect: '/loja/unidades' },
  { path: 'unidades/nova', redirect: '/loja/unidades/nova' },
  {
    path: 'unidades/:id',
    redirect: (to) => ({ path: `/loja/unidades/${String(to.params.id)}`, query: to.query }),
  },
];

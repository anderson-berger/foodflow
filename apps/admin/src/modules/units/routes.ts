import type { RouteRecordRaw } from 'vue-router';

export const unitsRoutes: RouteRecordRaw[] = [
  // Sem meta.permission: é o destino dos redirecionamentos, e a própria tela trata quem não lê.
  { path: 'unidades', component: () => import('./pages/UnitsListPage.vue') },
  {
    path: 'unidades/nova',
    component: () => import('./pages/UnitFormPage.vue'),
    meta: { permission: 'units.create' },
  },
  {
    path: 'unidades/:id',
    component: () => import('./pages/UnitFormPage.vue'),
    props: true,
    meta: { permission: 'units.update' },
  },
];

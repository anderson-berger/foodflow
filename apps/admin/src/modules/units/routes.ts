import type { RouteRecordRaw } from 'vue-router';
import { abaRedirect } from './aba-redirect';

export const unitsRoutes: RouteRecordRaw[] = [
  {
    path: 'loja/dados',
    component: () => import('./pages/StoreDataPage.vue'),
    meta: { permission: 'units.update' },
  },
  ...(['horarios', 'entrega', 'pagamento'] as const).map((tab) => ({
    path: `loja/${tab}`,
    component: () => import('./pages/StoreOperationPage.vue'),
    props: { tab },
    meta: { permission: 'units.update' as const },
  })),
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
    // ?aba=horarios|entrega|pagamento: vai à tela de Loja, com esta unidade ativa.
    beforeEnter: abaRedirect,
  },
  // URLs antigas: continuam levando à tela certa, com a query (?aba=) preservada.
  { path: 'unidades', redirect: '/loja/unidades' },
  { path: 'unidades/nova', redirect: '/loja/unidades/nova' },
  {
    path: 'unidades/:id',
    redirect: (to) => ({ path: `/loja/unidades/${String(to.params.id)}`, query: to.query }),
  },
];

import type { RouteRecordRaw } from 'vue-router';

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
  // Uma loja por tenant (spec 014): a lista e o criar unidade saíram. Sem meta.permission.
  { path: 'loja/unidades', redirect: '/loja/dados' },
  { path: 'loja/unidades/nova', redirect: '/loja/dados' },
  { path: 'loja/unidades/:id', redirect: '/loja/dados' },
  // URLs antigas.
  { path: 'unidades', redirect: '/loja/dados' },
  { path: 'unidades/nova', redirect: '/loja/dados' },
  { path: 'unidades/:id', redirect: '/loja/dados' },
];

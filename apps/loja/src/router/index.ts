import { defineRouter } from '#q-app';
import { createRouter, createWebHistory } from 'vue-router';
import { routes } from './routes';

export default defineRouter(() =>
  createRouter({
    history: createWebHistory(import.meta.env.QUASAR_VUE_ROUTER_BASE),
    routes,
    // Sem isto, a página nova abre com a rolagem da anterior.
    scrollBehavior: (_to, _from, saved) => saved ?? { left: 0, top: 0 },
  }),
);

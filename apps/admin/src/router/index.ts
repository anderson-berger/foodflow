import { defineRouter } from '#q-app';
import { createRouter, createWebHistory } from 'vue-router';
import { useSessionStore } from '../stores/session';
import { createSessionGuard } from './guards';
import { routes } from './routes';

export default defineRouter(({ store }) => {
  const router = createRouter({
    history: createWebHistory(import.meta.env.QUASAR_VUE_ROUTER_BASE),
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,
  });
  router.beforeEach(createSessionGuard(useSessionStore(store)));
  return router;
});

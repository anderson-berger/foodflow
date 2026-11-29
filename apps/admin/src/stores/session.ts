// A sessão do admin: o que o /api/auth/me devolve (spec 000, 7.3 e seção 12).
import { ApiError } from '@foodflow/api-client';
import type { LoginInput, MeResult, Permission } from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from '../boot/api';

export const useSessionStore = defineStore('session', () => {
  const me = ref<MeResult | null>(null);
  /** false: ainda não se sabe se há sessão. */
  const loaded = ref(false);
  const memberships = computed(() => me.value?.memberships ?? []);

  /** Botões e menus perguntam por permissão, nunca pelo nome do papel. */
  const can = (permission: Permission) => me.value?.permissions.includes(permission) ?? false;

  function clear() {
    me.value = null;
    loaded.value = true;
  }

  /** Sem sessão, `me` fica null; outro erro (ex.: sem rede) é lançado. */
  async function load() {
    try {
      me.value = await api.me();
      loaded.value = true;
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
      clear();
    }
  }

  async function ensureLoaded() {
    if (!loaded.value) await load();
  }

  async function login(input: LoginInput) {
    await api.login(input);
    await load();
  }

  async function selectTenant(tenantId: string) {
    await api.selectTenant({ tenantId });
    await load();
  }

  /** Só limpa se a API confirmar: senão o cookie continuaria valendo sem a pessoa saber. */
  async function logout() {
    await api.logout();
    clear();
  }

  return { me, loaded, memberships, can, clear, load, ensureLoaded, login, selectTenant, logout };
});

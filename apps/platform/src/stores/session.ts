// A sessão do operador: o que o GET /platform/me devolve (spec 010, seção 8).
import { ApiError } from '@foodflow/api-client';
import type { Account, LoginInput } from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../boot/api';

export const useSessionStore = defineStore('session', () => {
  const operator = ref<Account | null>(null);
  /** false: ainda não se sabe se há sessão. */
  const loaded = ref(false);

  function clear() {
    operator.value = null;
    loaded.value = true;
  }

  /** Sem sessão, `operator` fica null; outro erro (ex.: sem rede) é lançado. */
  async function load() {
    try {
      operator.value = (await api.platformMe()).account;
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

  /** Só limpa se a API confirmar: senão o cookie continuaria valendo sem o operador saber. */
  async function logout() {
    await api.logout();
    clear();
  }

  return { operator, loaded, clear, load, ensureLoaded, login, logout };
});

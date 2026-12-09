// A unidade em uso nas telas de Loja (spec 009, fase B). Guardada por empresa no navegador.
import type { Unit } from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from '../boot/api';
import { errorMessage } from '../errors';
import { useSessionStore } from './session';

export const ACTIVE_UNIT_KEY = 'ff.admin.active-unit.v1';

/** Com uma unidade, ela. Com várias, a guardada; se sumiu (ou não há), a primeira. */
export function resolveActiveUnit(units: readonly Unit[], stored: string | null): string | null {
  if (units.length === 0) return null;
  return units.find((unit) => unit.id === stored)?.id ?? units[0]!.id;
}

export const useActiveUnitStore = defineStore('active-unit', () => {
  const session = useSessionStore();
  const units = ref<Unit[]>([]);
  const activeId = ref<string | null>(null);
  const loading = ref(false);
  /** false: a lista ainda não chegou (não dá para dizer que não há unidade). */
  const loaded = ref(false);
  const error = ref<string | null>(null);

  const storageKey = () => `${ACTIVE_UNIT_KEY}:${session.me?.activeTenant?.id ?? ''}`;

  function remembered(): string | null {
    try {
      return localStorage.getItem(storageKey());
    } catch {
      return null;
    }
  }

  function remember(id: string) {
    try {
      localStorage.setItem(storageKey(), id);
    } catch {
      // Sem localStorage, a escolha vale só até recarregar.
    }
  }

  const active = computed(() => units.value.find((unit) => unit.id === activeId.value) ?? null);
  /** O seletor só aparece com mais de uma unidade. */
  const showSelector = computed(() => units.value.length > 1);

  async function load() {
    loading.value = true;
    error.value = null;
    try {
      units.value = await api.listUnits();
      loaded.value = true;
      activeId.value = resolveActiveUnit(units.value, remembered());
    } catch (err) {
      error.value = errorMessage(err);
    } finally {
      loading.value = false;
    }
  }

  function select(id: string) {
    activeId.value = id;
    remember(id);
  }

  const toggling = ref(false);
  const toggleError = ref<string | null>(null);

  /** Pausar e retomar: a tela muda só quando a API responde. */
  async function setPaused(paused: boolean) {
    const current = active.value;
    if (!current || toggling.value) return;
    toggling.value = true;
    toggleError.value = null;
    try {
      const updated = await (paused ? api.closeUnit(current.id) : api.openUnit(current.id));
      units.value = units.value.map((item) => (item.id === updated.id ? updated : item));
    } catch (err) {
      toggleError.value = errorMessage(err);
    } finally {
      toggling.value = false;
    }
  }

  return {
    units,
    activeId,
    active,
    loading,
    loaded,
    error,
    showSelector,
    toggling,
    toggleError,
    load,
    select,
    setPaused,
  };
});

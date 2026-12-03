// Estado da página de disponibilidade (spec 004, 11.2).
import { ApiError } from '@foodflow/api-client';
import type {
  CatalogSettings,
  SoldOutMode,
  StaffPizzaCatalog,
  StaffProductCatalog,
} from '@foodflow/contracts';
import { computed, ref, shallowRef } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import { useSessionStore } from '../../stores/session';
import { availabilityRows, type AvailabilityRow } from './availability';

export const CONFLICT_MESSAGE = 'Outra pessoa alterou o cardápio. Os dados foram recarregados.';

export function useAvailability() {
  const session = useSessionStore();
  const pizza = shallowRef<StaffPizzaCatalog | null>(null);
  const products = shallowRef<StaffProductCatalog | null>(null);
  const settings = shallowRef<CatalogSettings | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);
  const canToggle = computed(() => session.can('catalog.toggle_availability'));
  const canManage = computed(() => session.can('catalog.manage'));
  const rows = computed<AvailabilityRow[]>(() =>
    pizza.value && products.value ? availabilityRows(pizza.value, products.value) : [],
  );

  /** Os dados antigos ficam na tela durante a recarga. */
  async function load() {
    loading.value = true;
    error.value = null;
    try {
      [pizza.value, products.value, settings.value] = await Promise.all([
        api.getStaffPizzaCatalog(),
        api.getStaffProductCatalog(),
        api.getCatalogSettings(),
      ]);
    } catch (err) {
      pizza.value = null;
      products.value = null;
      settings.value = null;
      error.value = errorMessage(err);
    } finally {
      loading.value = false;
    }
  }

  async function handleSaveError(err: unknown) {
    if (err instanceof ApiError && err.code === 'version_conflict') {
      await load();
      // Se a recarga falhou, o erro dela é o que importa.
      if (!error.value) notice.value = CONFLICT_MESSAGE;
      return;
    }
    error.value = errorMessage(err);
  }

  /** O único caminho de gravação. true: gravou. */
  async function save(call: () => Promise<unknown>): Promise<boolean> {
    if (saving.value) return false;
    saving.value = true;
    error.value = null;
    notice.value = null;
    try {
      await call();
      await load();
      return true;
    } catch (err) {
      await handleSaveError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  const toggle = (row: Pick<AvailabilityRow, 'target' | 'id' | 'soldOut'>) =>
    save(() => api.setAvailability({ target: row.target, id: row.id, soldOut: !row.soldOut }));

  const setMode = (mode: SoldOutMode) =>
    save(() =>
      api.putCatalogSettings({ version: settings.value?.version ?? 0, soldOutMode: mode }),
    );

  return {
    settings,
    rows,
    loading,
    saving,
    error,
    notice,
    canToggle,
    canManage,
    load,
    toggle,
    setMode,
  };
}

// Estado da Configuração do cardápio (spec 013, seção 8), compartilhado entre as abas.
// Molde: modules/pizza-catalog/usePizzaCatalog.ts, adaptado ao StaffMenu.
import { ApiError } from '@foodflow/api-client';
import type { AvailabilityTarget, StaffMenu } from '@foodflow/contracts';
import { computed, ref, shallowRef } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import { useSessionStore } from '../../stores/session';
import { missingPricesMessage } from './missing-prices';

export const CONFLICT_MESSAGE = 'Outra pessoa alterou o cardápio. Os dados foram recarregados.';

/** Uma instância por página; cada aba a recebe na prop `state`. */
export function useMenuConfig() {
  const session = useSessionStore();
  const menu = shallowRef<StaffMenu | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);
  const canManage = computed(() => session.can('catalog.manage'));

  /** O cardápio antigo fica na tela durante a recarga, para as abas não serem recriadas. */
  async function load() {
    loading.value = true;
    error.value = null;
    try {
      menu.value = await api.getStaffMenu();
    } catch (err) {
      menu.value = null;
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
    if (err instanceof ApiError && err.code === 'prices_incomplete') {
      // Recarrega antes: o que falta pode ter sido criado por outra pessoa.
      await load();
      if (menu.value) error.value = missingPricesMessage(err.details ?? [], menu.value);
      return;
    }
    error.value = errorMessage(err);
  }

  /** O único caminho de gravação das abas. true: gravou. */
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

  const canToggle = computed(() => session.can('catalog.toggle_availability'));

  /** Esgota ou reativa um produto, variação ou opção, pelo mesmo caminho de gravação. */
  const toggleSoldOut = (target: AvailabilityTarget, id: string, soldOut: boolean) =>
    save(() => api.setAvailability({ target, id, soldOut }));

  return {
    menu,
    loading,
    saving,
    error,
    notice,
    canManage,
    canToggle,
    load,
    save,
    toggleSoldOut,
  };
}

export type MenuConfigState = ReturnType<typeof useMenuConfig>;

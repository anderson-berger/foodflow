// Estado da página de produtos (spec 004, 11.1), compartilhado entre as abas.
import { ApiError } from '@foodflow/api-client';
import type { StaffProductCatalog } from '@foodflow/contracts';
import { computed, ref, shallowRef } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import { useSessionStore } from '../../stores/session';

export const CONFLICT_MESSAGE = 'Outra pessoa alterou o cardápio. Os dados foram recarregados.';

/** Uma instância por página; cada aba a recebe na prop `state`. */
export function useProductCatalog() {
  const session = useSessionStore();
  const catalog = shallowRef<StaffProductCatalog | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);
  const canManage = computed(() => session.can('catalog.manage'));

  /** O catálogo antigo fica na tela durante a recarga, para as abas não serem recriadas. */
  async function load() {
    loading.value = true;
    error.value = null;
    try {
      catalog.value = await api.getStaffProductCatalog();
    } catch (err) {
      catalog.value = null;
      error.value = errorMessage(err);
    } finally {
      loading.value = false;
    }
  }

  async function handleSaveError(err: unknown) {
    if (
      err instanceof ApiError &&
      (err.code === 'version_conflict' || err.code === 'order_mismatch')
    ) {
      await load();
      // Se a recarga falhou, o erro dela é o que importa.
      if (!error.value) notice.value = CONFLICT_MESSAGE;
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
      // O catálogo é pequeno: recarregar evita juntar versões à mão.
      await load();
      return true;
    } catch (err) {
      await handleSaveError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  return { catalog, loading, saving, error, notice, canManage, load, save };
}

export type ProductCatalogState = ReturnType<typeof useProductCatalog>;

// Estado da página do cardápio (spec 001, seção 10), compartilhado entre as abas.
import { ApiError } from '@foodflow/api-client';
import { ERRORS, type ErrorDetail, type StaffPizzaCatalog } from '@foodflow/contracts';
import { computed, ref, shallowRef } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import { useSessionStore } from '../../stores/session';

export const CONFLICT_MESSAGE = 'Outra pessoa alterou o cardápio. Os dados foram recarregados.';

/** Troca os ids de details por nomes do catálogo, na ordem recebida. Id desconhecido fica de fora. */
export function missingPricesMessage(
  details: readonly ErrorDetail[],
  catalog: StaffPizzaCatalog,
): string {
  const lists: Record<string, readonly { id: string; name: string }[]> = {
    sizeId: catalog.sizes,
    tierId: catalog.tiers,
    itemId: catalog.optionGroups.flatMap((group) => group.items),
  };
  const found = details.flatMap(({ path, issue }) => {
    const name = lists[path]?.find((entry) => entry.id === issue)?.name;
    return name === undefined ? [] : [{ path, name }];
  });
  if (found.length === 0) return `${ERRORS.prices_incomplete.message}.`;

  const names = found.map((entry) => entry.name).join(', ');
  // sizeId: gravando uma faixa ou opção. tierId e itemId: ativando um tamanho.
  return found.some((entry) => entry.path === 'sizeId')
    ? `Preencha o preço de todos os tamanhos ativos. Falta: ${names}.`
    : `Antes de ativar, preencha o preço deste tamanho em: ${names}.`;
}

/** Uma instância por página; cada aba a recebe na prop `state`. */
export function usePizzaCatalog() {
  const session = useSessionStore();
  const catalog = shallowRef<StaffPizzaCatalog | null>(null);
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
      catalog.value = await api.getStaffPizzaCatalog();
    } catch (err) {
      catalog.value = null;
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
      if (catalog.value) error.value = missingPricesMessage(err.details ?? [], catalog.value);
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

export type PizzaCatalogState = ReturnType<typeof usePizzaCatalog>;

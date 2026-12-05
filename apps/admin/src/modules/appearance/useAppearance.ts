// Estado da página de aparência (spec 007, seção 9).
import { ApiError } from '@foodflow/api-client';
import type { Appearance, ThemeTokens } from '@foodflow/contracts';
import { computed, ref, shallowRef } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import { useSessionStore } from '../../stores/session';

export const CONFLICT_MESSAGE = 'Outra pessoa alterou a aparência. Os dados foram recarregados.';

export function useAppearance() {
  const session = useSessionStore();
  const appearance = shallowRef<Appearance | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);
  const canManage = computed(() => session.can('catalog.manage'));

  async function load() {
    loading.value = true;
    error.value = null;
    try {
      appearance.value = await api.getAppearance();
    } catch (err) {
      appearance.value = null;
      error.value = errorMessage(err);
    } finally {
      loading.value = false;
    }
  }

  /** O único caminho de gravação. A resposta traz a aparência inteira e o version novo. */
  async function save(call: () => Promise<Appearance>): Promise<boolean> {
    if (saving.value) return false;
    saving.value = true;
    error.value = null;
    notice.value = null;
    try {
      appearance.value = await call();
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.code === 'version_conflict') {
        await load();
        // Se a recarga falhou, o erro dela é o que importa.
        if (!error.value) notice.value = CONFLICT_MESSAGE;
      } else {
        error.value = errorMessage(err);
      }
      return false;
    } finally {
      saving.value = false;
    }
  }

  const saveTheme = (theme: ThemeTokens) =>
    save(() => api.putAppearanceTheme({ ...theme, version: appearance.value?.version ?? 0 }));

  const setImage = (kind: 'logo' | 'cover', key: string) =>
    save(() => api.putAppearanceImage(kind, { key }));

  const removeImage = (kind: 'logo' | 'cover') => save(() => api.deleteAppearanceImage(kind));

  return {
    appearance,
    loading,
    saving,
    error,
    notice,
    canManage,
    load,
    saveTheme,
    setImage,
    removeImage,
  };
}

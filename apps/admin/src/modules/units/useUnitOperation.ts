// Estado da página da unidade (spec 005, seção 10), compartilhado entre as abas.
import { ApiError } from '@foodflow/api-client';
import type { UnitOperation } from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import { useSessionStore } from '../../stores/session';
import { NO_SETTINGS, settingsFormError, toPutSettings, toSettingsForm } from './settings-form';
import { CONFLICT_MESSAGE } from './useUnits';

/** Uma instância por página; cada aba a recebe na prop `state`. */
export function useUnitOperation(unitId: string) {
  const session = useSessionStore();
  const operation = shallowRef<UnitOperation | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);
  const success = ref<string | null>(null);
  const canManage = computed(() => session.can('units.update'));
  /** Entrega e pagamento: um formulário só, gravado junto (`PUT /settings`). */
  const form = reactive(toSettingsForm(NO_SETTINGS));
  /** O formulário só volta ao gravado quando a versão muda: salvar outra aba não o apaga. */
  let formVersion: number | null = null;
  const preview = ref('');

  /** A operação antiga fica na tela durante a recarga, para as abas não serem recriadas. */
  async function load() {
    loading.value = true;
    error.value = null;
    try {
      const loaded = await api.getUnitOperation(unitId);
      operation.value = loaded;
      if (formVersion !== loaded.settings.version) {
        Object.assign(form, toSettingsForm(loaded.settings));
        formVersion = loaded.settings.version;
      }
    } catch (err) {
      operation.value = null;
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

  /** O único caminho de gravação das abas. true: gravou. */
  async function save(call: () => Promise<unknown>, done?: string): Promise<boolean> {
    if (saving.value) return false;
    saving.value = true;
    error.value = null;
    notice.value = null;
    success.value = null;
    try {
      await call();
      // Os dados são poucos: recarregar evita juntar versões à mão.
      await load();
      success.value = done ?? null;
      return true;
    } catch (err) {
      await handleSaveError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  /** Entrega e Pagamento gravam as configurações inteiras. */
  async function saveSettings(): Promise<boolean> {
    const current = operation.value;
    if (!current) return false;
    const invalid = settingsFormError(
      form,
      current.neighborhoods.filter((row) => row.active).length,
    );
    if (invalid) {
      error.value = `${invalid}.`;
      notice.value = null;
      success.value = null;
      return false;
    }
    return save(
      () => api.putUnitSettings(unitId, toPutSettings(form, current.settings.version)),
      'Configurações salvas.',
    );
  }

  /** O "copia e cola" de R$ 1,00 com a chave gravada. */
  async function previewPix(): Promise<void> {
    error.value = null;
    notice.value = null;
    success.value = null;
    try {
      preview.value = (await api.pixPreview(unitId, 100)).payload;
    } catch (err) {
      preview.value = '';
      error.value = errorMessage(err);
    }
  }

  return {
    operation,
    loading,
    saving,
    error,
    notice,
    success,
    canManage,
    form,
    preview,
    load,
    save,
    saveSettings,
    previewPix,
  };
}

export type UnitOperationState = ReturnType<typeof useUnitOperation>;

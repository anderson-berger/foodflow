// Estado e chamadas das telas de Unidades (spec 000, 10.6): o gabarito das próximas telas.
import { ApiError } from '@foodflow/api-client';
import type { ErrorDetail, Unit, UpdateUnitInput } from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import {
  ADDRESS_MESSAGES,
  addressChanged,
  addressFormError,
  emptyAddressForm,
  toAddressForm,
  toAddressInput,
  type AddressField,
  type AddressForm,
} from './address-form';

export function useUnits() {
  const units = ref<Unit[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);
  /** Unidades com pausar ou retomar em andamento. */
  const toggling = reactive(new Set<string>());

  const replace = (unit: Unit) => {
    units.value = units.value.map((current) => (current.id === unit.id ? unit : current));
  };

  async function load() {
    loading.value = true;
    error.value = null;
    try {
      units.value = await api.listUnits();
    } catch (err) {
      error.value = errorMessage(err);
    } finally {
      loading.value = false;
    }
  }

  /** O botão muda o estado na hora e volta ao anterior se a chamada falhar. */
  async function change(unit: Unit, pausing: boolean) {
    if (toggling.has(unit.id)) return;
    toggling.add(unit.id);
    error.value = null;
    const status = { ...unit.status, open: !pausing, paused: pausing };
    replace({ ...unit, isOpen: !pausing, status });
    try {
      replace(await (pausing ? api.closeUnit(unit.id) : api.openUnit(unit.id)));
    } catch (err) {
      replace(unit);
      error.value = errorMessage(err);
    } finally {
      toggling.delete(unit.id);
    }
  }

  /** `POST /close`: pausa até o fim do turno. */
  const pause = (unit: Unit) => change(unit, true);
  /** `POST /open`: tira a pausa. */
  const resume = (unit: Unit) => change(unit, false);

  return { units, loading, error, toggling, load, pause, resume };
}

export const CONFLICT_MESSAGE = 'Outra pessoa alterou esta unidade. Os dados foram recarregados.';

const FIELD_MESSAGES = {
  name: 'Use de 2 a 80 caracteres.',
  phone: 'Informe DDD + número, só dígitos.',
  ...addressMessages(),
};

/** `address.street` e os outros: o caminho que a API devolve e que a tela confere antes. */
function addressMessages() {
  const entries = Object.entries(ADDRESS_MESSAGES) as [AddressField, string][];
  return Object.fromEntries(entries.map(([field, text]) => [`address.${field}`, text])) as Record<
    `address.${AddressField}`,
    string
  >;
}

type Field = keyof typeof FIELD_MESSAGES;

const isField = (path: string): path is Field => Object.hasOwn(FIELD_MESSAGES, path);

interface FormValues {
  name: string;
  phone: string;
  address: AddressForm;
}

const toFormValues = (unit: Unit): FormValues => ({
  name: unit.name,
  phone: unit.phone ?? '',
  address: toAddressForm(unit.address),
});

/** Campo vazio vai como null, nunca como "". */
const toInput = ({ name, phone, address }: FormValues) => ({
  name: name.trim(),
  phone: phone.trim() || null,
  address: toAddressInput(address),
});

/** Só o que mudou, mais o version; null se nada mudou. */
function changesFrom(original: Unit, form: FormValues): UpdateUnitInput | null {
  const { name, phone, address } = toInput(form);
  const changes = {
    ...(name === original.name ? {} : { name }),
    ...(phone === original.phone ? {} : { phone }),
    // O endereço é comparado por valor; o texto antigo (addressLine) não é editável.
    ...(addressChanged(original.address, form.address) ? { address } : {}),
  };
  return Object.keys(changes).length === 0 ? null : { version: original.version, ...changes };
}

/** Sem unitId, o formulário cria; com ele, edita. */
export function useUnitForm(unitId?: string) {
  const form = reactive<FormValues>({ name: '', phone: '', address: emptyAddressForm() });
  /** A unidade como a API a devolveu; é dela que saem o version e o que mudou. */
  const original = shallowRef<Unit | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);
  const fieldErrors = ref<Partial<Record<Field, string>>>({});
  /** O texto antigo de uma loja sem endereço estruturado; some quando ela for refeita. */
  const legacyLine = computed(() =>
    original.value !== null && original.value.address === null ? original.value.addressLine : null,
  );
  /** Na edição: o formulário difere do que a API devolveu? */
  const dirty = computed(
    () => original.value !== null && changesFrom(original.value, form) !== null,
  );
  /** Descartar: o que a API devolveu volta para o formulário. */
  function discard() {
    if (original.value) Object.assign(form, toFormValues(original.value));
    fieldErrors.value = {};
  }
  /** Na edição, só depois de carregar: sem isso não há o que salvar. */
  const ready = () => unitId === undefined || original.value !== null;

  async function load() {
    if (unitId === undefined) return;
    loading.value = true;
    error.value = null;
    try {
      const unit = await api.getUnit(unitId);
      original.value = unit;
      Object.assign(form, toFormValues(unit));
    } catch (err) {
      // Dados antigos na tela fariam o próximo salvar repetir o conflito.
      original.value = null;
      error.value = errorMessage(err);
    } finally {
      loading.value = false;
    }
  }

  function showFieldErrors(details: readonly ErrorDetail[]): boolean {
    const fields = details.map((detail) => detail.path).filter(isField);
    fieldErrors.value = Object.fromEntries(fields.map((field) => [field, FIELD_MESSAGES[field]]));
    return fields.length > 0;
  }

  async function handleSaveError(err: unknown) {
    if (err instanceof ApiError && err.code === 'version_conflict') {
      await load();
      // Se a recarga falhou, o erro dela é o que importa.
      if (!error.value) notice.value = CONFLICT_MESSAGE;
      return;
    }
    if (err instanceof ApiError && err.code === 'validation_failed') {
      if (showFieldErrors(err.details ?? [])) return;
    }
    error.value = errorMessage(err);
  }

  /** true: pode sair do formulário. */
  async function save(): Promise<boolean> {
    if (saving.value || !ready()) return false;
    const addressErrors = addressFormError(form.address);
    if (Object.keys(addressErrors).length > 0) {
      error.value = null;
      notice.value = null;
      fieldErrors.value = Object.fromEntries(
        Object.entries(addressErrors).map(([field, text]) => [`address.${field}`, text]),
      );
      return false;
    }
    saving.value = true;
    error.value = null;
    notice.value = null;
    fieldErrors.value = {};
    try {
      if (original.value === null) {
        await api.createUnit(toInput(form));
      } else {
        const changes = changesFrom(original.value, form);
        if (changes) await api.updateUnit(original.value.id, changes);
      }
      return true;
    } catch (err) {
      await handleSaveError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  return {
    form,
    loading,
    saving,
    error,
    notice,
    fieldErrors,
    legacyLine,
    dirty,
    ready,
    load,
    save,
    discard,
  };
}

// Estado do Início (spec 009, fase C): busca o que o roteiro e a operação precisam.
// Cada chamada falha sozinha: o passo afetado vira "Não foi possível verificar".
import type {
  Appearance,
  StaffOrder,
  StaffPizzaCatalog,
  StaffProductCatalog,
  Unit,
  UnitOperation,
} from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import { useActiveUnitStore } from '../../stores/active-unit';
import { useSessionStore } from '../../stores/session';
import { setupSteps, type Fetched, type SetupInput, type StepSource } from './setup-steps';

async function attempt<T>(call: () => Promise<T>): Promise<Fetched<T>> {
  try {
    return { status: 'ok', data: await call() };
  } catch {
    return { status: 'error' };
  }
}

export function useHome() {
  const session = useSessionStore();
  const store = useActiveUnitStore();

  const operation = shallowRef<Fetched<UnitOperation> | null>(null);
  const pizzas = shallowRef<Fetched<StaffPizzaCatalog> | null>(null);
  const products = shallowRef<Fetched<StaffProductCatalog> | null>(null);
  const appearance = shallowRef<Fetched<Appearance> | null>(null);
  const orders = shallowRef<Fetched<StaffOrder[]> | null>(null);
  const loading = ref(true);
  const toggling = ref(false);
  const toggleError = ref<string | null>(null);

  const canConfigure = computed(() => session.can('units.update') || session.can('catalog.manage'));
  const canSeeOrders = computed(() => session.can('orders.read'));
  const canToggle = computed(() => session.can('units.toggle_open'));
  const unit = computed<Unit | null>(() => store.active);

  /** O mesmo que a lista de Unidades faz: a lista que falhou vira "sem verificar". */
  const unitFetched = computed<Fetched<Unit | null>>(() =>
    store.error && !store.loaded ? { status: 'error' } : { status: 'ok', data: unit.value },
  );

  const steps = computed(() => {
    const input: SetupInput = {
      unit: unitFetched.value,
      operation: operation.value,
      pizzas: pizzas.value ?? { status: 'error' },
      products: products.value ?? { status: 'error' },
      appearance: appearance.value ?? { status: 'error' },
    };
    return setupSteps(input);
  });

  const loaders: Record<Exclude<StepSource, 'units'>, () => Promise<void>> = {
    operation: async () => {
      const id = store.activeId;
      operation.value = id ? await attempt(() => api.getUnitOperation(id)) : null;
    },
    pizzas: async () => void (pizzas.value = await attempt(() => api.getStaffPizzaCatalog())),
    products: async () => void (products.value = await attempt(() => api.getStaffProductCatalog())),
    appearance: async () => void (appearance.value = await attempt(() => api.getAppearance())),
  };

  async function loadOrders() {
    const id = store.activeId;
    if (!id || !canSeeOrders.value) {
      orders.value = null;
      return;
    }
    // Uma busca só, a mesma do painel de pedidos; sem consulta periódica no Início.
    orders.value = await attempt(async () => (await api.listStaffOrders(id)).orders);
  }

  async function load() {
    loading.value = true;
    await store.load();
    await Promise.all([
      ...(canConfigure.value
        ? [loaders.operation(), loaders.pizzas(), loaders.products(), loaders.appearance()]
        : []),
      loadOrders(),
    ]);
    loading.value = false;
  }

  /** "Tentar de novo" de um passo: só as chamadas dele. */
  async function retry(sources: readonly StepSource[]) {
    if (sources.includes('units')) {
      await store.load();
      await Promise.all([loaders.operation(), loadOrders()]);
    }
    await Promise.all(
      sources.filter((source) => source !== 'units').map((source) => loaders[source]()),
    );
  }

  const pending = computed(() =>
    orders.value?.status === 'ok'
      ? orders.value.data.filter((order) => order.status === 'pending')
      : [],
  );

  /** Pausar e retomar: mesma chamada da lista de Unidades, a tela muda só quando a API responde. */
  async function setPaused(paused: boolean) {
    const current = unit.value;
    if (!current || toggling.value) return;
    toggling.value = true;
    toggleError.value = null;
    try {
      const updated = await (paused ? api.closeUnit(current.id) : api.openUnit(current.id));
      store.units = store.units.map((item) => (item.id === updated.id ? updated : item));
    } catch (err) {
      toggleError.value = errorMessage(err);
    } finally {
      toggling.value = false;
    }
  }

  return reactive({
    loading,
    steps,
    unit,
    orders,
    pending,
    canConfigure,
    canSeeOrders,
    canToggle,
    toggling,
    toggleError,
    load,
    retry,
    setPaused,
  });
}

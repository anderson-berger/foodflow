// Estado do painel de pedidos: unidade, consulta periódica e falhas (spec 006, 11.1; decisão 108).
import { ApiError } from '@foodflow/api-client';
import type { StaffOrder, Unit } from '@foodflow/contracts';
import { computed, ref } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import { groupByColumn, mergeOrders, pruneClosed } from './order-board';

export const ORDERS_UNIT_KEY = 'ff.admin.orders-unit.v1';
export const POLL_MS = 4_000;
export const OFFLINE_AFTER = 3;
export const OFFLINE_MESSAGE = 'Sem conexão. Tentando de novo…';

function remembered(): string | null {
  try {
    return localStorage.getItem(ORDERS_UNIT_KEY);
  } catch {
    return null;
  }
}

function remember(id: string) {
  try {
    localStorage.setItem(ORDERS_UNIT_KEY, id);
  } catch {
    // Sem localStorage, o painel funciona sem lembrar a unidade.
  }
}

export function useOrderBoard() {
  const units = ref<Unit[]>([]);
  const unitId = ref<string | null>(null);
  const orders = ref<StaffOrder[]>([]);
  const now = ref<string | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const offline = ref(false);
  // Verdadeiro depois da primeira resposta boa da unidade.
  const loaded = ref(false);
  const columns = computed(() => groupByColumn(orders.value));

  let cursor: string | null = null;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = true;
  // Cada carga nova (troca de unidade, stop) invalida a resposta que ainda está a caminho.
  let generation = 0;

  function schedule() {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(() => void poll(), POLL_MS);
  }

  async function poll() {
    const unit = unitId.value;
    if (!unit || stopped) return;
    const mine = generation;
    const first = cursor === null;
    if (first) loading.value = true;
    try {
      const result = await api.listStaffOrders(unit, cursor ?? undefined);
      if (mine !== generation) return;
      orders.value = pruneClosed(
        first ? result.orders : mergeOrders(orders.value, result.orders),
        result.cursor,
      );
      cursor = result.cursor;
      loaded.value = true;
      now.value = result.cursor;
      failures = 0;
      offline.value = false;
      error.value = null;
    } catch (err) {
      if (mine !== generation) return;
      if (err instanceof ApiError && err.status === 401) {
        // O boot limpa a sessão e leva ao login; aqui só para de consultar.
        stopped = true;
        return;
      }
      failures += 1;
      if (failures >= OFFLINE_AFTER) offline.value = true;
      if (first) error.value = errorMessage(err);
    } finally {
      if (mine === generation) {
        loading.value = false;
        schedule();
      }
    }
  }

  function reset() {
    generation += 1;
    clearTimeout(timer);
    orders.value = [];
    now.value = null;
    cursor = null;
    failures = 0;
    offline.value = false;
    loaded.value = false;
    error.value = null;
    loading.value = false;
  }

  async function start() {
    stopped = false;
    error.value = null;
    const mine = generation;
    try {
      units.value = await api.listUnits();
    } catch (err) {
      if (mine === generation && !stopped) error.value = errorMessage(err);
      return;
    }
    if (stopped || mine !== generation) return;
    const saved = remembered();
    unitId.value = units.value.find((u) => u.id === saved)?.id ?? units.value[0]?.id ?? null;
    await poll();
  }

  function stop() {
    stopped = true;
    generation += 1;
    clearTimeout(timer);
  }

  /** Junta um pedido que veio de uma ação, pelo mesmo mergeOrders (fica a versão maior). */
  function upsert(order: StaffOrder) {
    orders.value = mergeOrders(orders.value, [order]);
  }

  function selectUnit(id: string) {
    remember(id);
    unitId.value = id;
    reset();
    void poll();
  }

  return {
    units,
    unitId,
    orders,
    now,
    columns,
    loading,
    error,
    offline,
    loaded,
    start,
    stop,
    selectUnit,
    upsert,
  };
}

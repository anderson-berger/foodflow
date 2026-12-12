<script setup lang="ts">
import { useQuasar } from 'quasar';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import AutoCancelDialog from '../components/AutoCancelDialog.vue';
import OrderCard from '../components/OrderCard.vue';
import OrderDetailDialog from '../components/OrderDetailDialog.vue';
import { cardView, COLUMN_TITLES, type BoardColumn } from '../order-board';
import { useOrderAlarm } from '../useOrderAlarm';
import { OFFLINE_MESSAGE, useOrderBoard } from '../useOrderBoard';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTabs from '../../../components/ui/FfTabs.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import EmptyState from '../../../components/EmptyState.vue';

const $q = useQuasar();
const {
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
} = useOrderBoard();

const alarm = useOrderAlarm({ orders, offline, loaded });
// O diálogo só abre uma vez por visita; "Continuar sem som" o fecha sem iniciar o turno.
const askShift = ref(true);
async function beginShift() {
  await alarm.startShift();
  askShift.value = false;
}

const OPEN_COLUMNS: BoardColumn[] = ['new', 'in_progress', 'ready'];
const ALL_COLUMNS: BoardColumn[] = [...OPEN_COLUMNS, 'closed'];

const wide = computed(() => $q.screen.gt.sm);
const tab = ref<BoardColumn>('new');
const tabModel = computed({
  get: () => tab.value,
  set: (value: string | undefined) => {
    if (value) tab.value = value as BoardColumn;
  },
});
const unitOptions = computed(() => units.value.map((u) => ({ label: u.name, value: u.id })));
const tabItems = computed(() =>
  ALL_COLUMNS.map((column) => ({
    value: column,
    label: COLUMN_TITLES[column],
    count: columns.value[column].length,
  })),
);
const unitName = computed(() => units.value.find((u) => u.id === unitId.value)?.name ?? '');
// Guarda o id, não o pedido: a consulta periódica atualiza o que está aberto.
const openId = ref<string | null>(null);
const openOrder = computed(() => orders.value.find((o) => o.id === openId.value) ?? null);
const views = (column: BoardColumn) =>
  now.value
    ? columns.value[column].map((order) => ({ id: order.id, view: cardView(order, now.value!) }))
    : [];

onMounted(start);
onUnmounted(() => {
  stop();
  alarm.stop();
});
</script>

<template>
  <PageShell>
    <PageHeader title="Pedidos" description="O painel do balcão: aceite, prepare e entregue.">
      <template #actions>
        <div class="board__tools">
          <AutoCancelDialog v-if="unitId" :key="unitId" :unit-id="unitId" />
          <FfField v-if="units.length > 1" label="Unidade" class="board__unit">
            <template #default="{ id }">
              <q-select
                :model-value="unitId"
                :for="id"
                :options="unitOptions"
                emit-value
                map-options
                outlined
                @update:model-value="selectUnit"
              />
            </template>
          </FfField>
          <span v-else>{{ unitName }}</span>
        </div>
      </template>
    </PageHeader>

    <FfNotice v-if="!alarm.shiftStarted.value && !askShift" tone="attention">
      Sem som: os pedidos novos não vão tocar.
      <template #action>
        <q-btn class="ff-btn" label="Iniciar turno" @click="beginShift" outline no-caps dense />
      </template>
    </FfNotice>
    <FfNotice v-if="alarm.shiftStarted.value && !alarm.notificationsAllowed.value" tone="attention">
      As notificações estão bloqueadas neste navegador.
    </FfNotice>
    <FfNotice v-if="offline" tone="error">{{ OFFLINE_MESSAGE }}</FfNotice>
    <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
    <q-spinner v-if="loading" size="2em" aria-label="Carregando" />

    <template v-if="unitId">
      <div v-if="wide">
        <div class="board__columns">
          <section v-for="column in OPEN_COLUMNS" :key="column" class="board__column">
            <h2
              class="board__title"
              :class="{ 'board__title--attention': column === 'new' && columns.new.length > 0 }"
            >
              {{ COLUMN_TITLES[column] }} ({{ columns[column].length }})
            </h2>
            <OrderCard
              v-for="item in views(column)"
              :key="item.id"
              :view="item.view"
              @open="openId = item.id"
            />
            <p v-if="columns[column].length === 0" class="board__empty">Nenhum pedido.</p>
          </section>
        </div>
        <q-expansion-item
          class="q-mt-md"
          :label="`${COLUMN_TITLES.closed} (${columns.closed.length})`"
        >
          <OrderCard
            v-for="item in views('closed')"
            :key="item.id"
            :view="item.view"
            @open="openId = item.id"
          />
          <p v-if="columns.closed.length === 0" class="board__empty">Nenhum pedido.</p>
        </q-expansion-item>
      </div>

      <div v-else>
        <FfTabs
          v-model="tabModel"
          variant="underline"
          :tabs="tabItems"
          label="Colunas do painel"
          class="q-mb-md"
        />
        <div role="tabpanel">
          <OrderCard
            v-for="item in views(tab)"
            :key="item.id"
            :view="item.view"
            @open="openId = item.id"
          />
          <p v-if="columns[tab].length === 0" class="board__empty">Nenhum pedido.</p>
        </div>
      </div>
    </template>
    <EmptyState
      v-else-if="!loading && !error && units.length === 0"
      icon="store"
      title="Nenhuma unidade disponível"
      text="Esta loja ainda não tem unidade. Fale com o suporte."
    />
    <q-dialog :model-value="askShift && !alarm.shiftStarted.value" persistent maximized>
      <q-card class="flex flex-center column q-pa-lg text-center">
        <q-btn
          class="ff-btn"
          label="Iniciar turno"
          data-testid="start-shift"
          @click="beginShift"
          color="primary"
          unelevated
          no-caps
        />
        <p class="q-mt-md">Libera o som do alarme e mantém a tela acesa.</p>
        <q-btn
          label="Continuar sem som"
          class="ff-btn q-mt-sm"
          @click="askShift = false"
          flat
          no-caps
        />
      </q-card>
    </q-dialog>
    <OrderDetailDialog :order="openOrder" :upsert="upsert" @close="openId = null" />
  </PageShell>
</template>

<style scoped>
.board__tools {
  display: flex;
  flex-wrap: nowrap;
  gap: 12px;
  align-items: flex-end;
}

.board__unit {
  flex: 0 0 14rem;
}

.board__columns {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  align-items: start;
}

.board__column {
  padding: 20px;
  background: var(--ff-surface);
  border-radius: var(--ff-radius-card);
}

.board__title {
  margin: 0 0 16px;
  font-size: 17px;
  line-height: 1.3;
  font-weight: 700;
}

.board__title--attention {
  color: var(--ff-attention);
}

.board__empty {
  margin: 0;
  color: var(--ff-text-3);
}

@media (max-width: 599px) {
  .board__tools {
    flex-wrap: wrap;
    width: 100%;
  }

  .board__unit {
    flex: 1 1 14rem;
  }
}
</style>

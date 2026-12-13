<script setup lang="ts">
import { useQuasar } from 'quasar';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import AutoCancelDialog from '../components/AutoCancelDialog.vue';
import OrderCard from '../components/OrderCard.vue';
import OrderDetailDialog from '../components/OrderDetailDialog.vue';
import { cardView, COLUMN_TITLES, type BoardColumn } from '../order-board';
import { useOrderAlarm } from '../useOrderAlarm';
import { OFFLINE_MESSAGE, useOrderBoard } from '../useOrderBoard';
import FfButton from '../../../components/ui/FfButton.vue';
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
        <span v-if="alarm.shiftStarted.value" class="shift-on" role="status">
          <span class="shift-on__dot" aria-hidden="true"></span>Turno iniciado · som ligado
        </span>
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
        </div>
      </template>
    </PageHeader>

    <section v-if="!alarm.shiftStarted.value" class="shift" aria-labelledby="shift-title">
      <span class="shift__icon" aria-hidden="true">
        <q-icon name="notifications_off" size="22px" />
      </span>
      <div class="shift__text">
        <h2 id="shift-title" class="shift__title">O som está desligado</h2>
        <p class="shift__description">
          Inicie o turno para o alarme tocar a cada pedido novo e a tela ficar acesa.
        </p>
      </div>
      <FfButton
        label="Iniciar turno"
        icon="notifications_active"
        data-testid="start-shift"
        class="shift__action"
        @click="alarm.startShift"
      />
    </section>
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
        <div class="board__closed">
          <q-expansion-item
            header-class="board__closed-label"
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
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius-card);
}

.board__closed {
  margin-top: 20px;
  overflow: hidden;
  background: var(--ff-surface);
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius-card);
}

.board__closed :deep(.board__closed-label) {
  font-size: 14.5px;
  font-weight: 600;
}

.shift {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px 20px;
  margin-bottom: 20px;
  background: var(--ff-surface);
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius-card);
}

.shift__icon {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  color: var(--ff-warning);
  background: var(--ff-warning-bg);
  border-radius: 12px;
}

.shift__text {
  flex: 1;
  min-width: 0;
}

.shift__title {
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 17px;
  font-weight: 700;
}

.shift__description {
  margin: 2px 0 0;
  font-size: 13.5px;
  line-height: 1.45;
  color: var(--ff-text-3);
}

.shift-on {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 14px;
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  color: var(--ff-success);
  background: var(--ff-success-bg);
  border-radius: 999px;
}

.shift-on__dot {
  width: 8px;
  height: 8px;
  background: var(--ff-success-dot);
  border-radius: 50%;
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
  .shift {
    flex-wrap: wrap;
    gap: 14px;
    padding: 16px;
  }

  .shift__action {
    width: 100%;
  }

  .board__tools {
    flex-wrap: wrap;
    width: 100%;
  }

  .board__unit {
    flex: 1 1 14rem;
  }
}
</style>

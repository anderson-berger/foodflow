<script setup lang="ts">
// Uma linha da semana: dia, toggle, turnos inline, linha do tempo e o menu do dia.
import { computed } from 'vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { crossesMidnight, isAllDay, timelineBars, type ShiftRow } from '../shifts-form';
import ShiftTimeline from './ShiftTimeline.vue';

const props = defineProps<{
  name: string;
  rows: ShiftRow[];
  today: boolean;
  /** Minuto do dia agora, no fuso da loja; só vale na linha de hoje. */
  nowMinute: number | null;
  error: string | null;
  canManage: boolean;
  maxRows: number;
}>();
const emit = defineEmits<{
  toggle: [open: boolean];
  'update-time': [index: number, field: 'opens' | 'closes', value: string];
  add: [];
  remove: [index: number];
  copy: [];
  clear: [];
}>();

const isOpen = computed(() => props.rows.length > 0);
const bars = computed(() => timelineBars(props.rows));
</script>

<template>
  <div class="day" :class="{ 'day--closed': !isOpen }" role="group" :aria-label="name">
    <div class="day__name">
      <span class="day__label">{{ name }}</span>
      <FfTag v-if="today" tone="primary" label="Hoje" />
    </div>

    <div class="day__toggle">
      <q-toggle
        :model-value="isOpen"
        color="primary"
        :aria-label="`${isOpen ? 'Fechar' : 'Abrir'} ${name}`"
        :disable="!canManage"
        @update:model-value="emit('toggle', $event)"
      />
    </div>

    <div class="day__shifts">
      <span v-if="!isOpen" class="day__closed">Fechado o dia todo</span>
      <div v-for="(row, index) in rows" :key="index" class="shift">
        <q-input
          :model-value="row.opens"
          type="time"
          outlined
          dense
          class="shift__time"
          :aria-label="`Abre, turno ${index + 1}`"
          :disable="!canManage"
          @update:model-value="emit('update-time', index, 'opens', String($event ?? ''))"
        />
        <span class="shift__dash" aria-hidden="true">–</span>
        <q-input
          :model-value="row.closes"
          type="time"
          outlined
          dense
          class="shift__time"
          :aria-label="`Fecha, turno ${index + 1}`"
          :disable="!canManage"
          @update:model-value="emit('update-time', index, 'closes', String($event ?? ''))"
        />
        <FfTag v-if="isAllDay(row)" tone="primary" label="24 horas" />
        <FfTag v-else-if="crossesMidnight(row)" tone="neutral" label="+1 dia" />
        <q-btn
          v-if="canManage"
          icon="sym_r_close"
          :aria-label="`Remover turno ${index + 1} de ${name}`"
          @click="emit('remove', index)"
          flat
          dense
          round
        />
      </div>
      <q-btn
        v-if="canManage && isOpen && rows.length < maxRows"
        class="shift__add"
        label="+ turno"
        @click="emit('add')"
        flat
        no-caps
        dense
      />
    </div>

    <ShiftTimeline class="day__timeline" :bars="bars" :now-minute="today ? nowMinute : null" />

    <div class="day__menu">
      <q-btn
        v-if="canManage"
        icon="sym_r_more_horiz"
        :aria-label="`Mais ações de ${name}`"
        flat
        dense
        round
      >
        <q-menu anchor="bottom right" self="top right">
          <q-list class="day__menu-list">
            <q-item v-close-popup clickable :disable="!isOpen" @click="emit('copy')">
              <q-item-section>Copiar para…</q-item-section>
            </q-item>
            <q-item v-close-popup clickable :disable="!isOpen" @click="emit('clear')">
              <q-item-section>Limpar</q-item-section>
            </q-item>
          </q-list>
        </q-menu>
      </q-btn>
    </div>

    <p v-if="error" class="day__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.day {
  display: grid;
  grid-template-columns: var(--shifts-cols);
  grid-template-areas:
    'name toggle shifts timeline menu'
    '. . error error error';
  column-gap: 16px;
  row-gap: 6px;
  align-items: center;
  padding: 12px 16px;
  border-top: 1px solid var(--ff-divider);
}

.day--closed {
  background: var(--ff-bg);
}

.day__name {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  align-items: center;
  grid-area: name;
  min-width: 0;
}

.day__label {
  font-size: 15px;
  font-weight: 700;
  text-transform: capitalize;
}

.day--closed .day__label {
  font-weight: 600;
  color: var(--ff-text-3);
}

.day__toggle {
  grid-area: toggle;
}

.day__shifts {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
  grid-area: shifts;
  min-width: 0;
}

.day__closed {
  color: var(--ff-text-3);
}

.shift {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  align-items: center;
  font-variant-numeric: tabular-nums;
}

.shift__time {
  width: 124px;
  font-variant-numeric: tabular-nums;
}

.shift__dash {
  color: var(--ff-text-3);
}

.day__timeline {
  grid-area: timeline;
}

.day__menu {
  display: flex;
  justify-content: flex-end;
  grid-area: menu;
}

.day__menu-list {
  min-width: 160px;
}

.day__error {
  grid-area: error;
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-error);
}

@media (max-width: 900px) {
  .day {
    grid-template-columns: minmax(0, 1fr) auto auto;
    grid-template-areas:
      'name toggle menu'
      'shifts shifts shifts'
      'timeline timeline timeline'
      'error error error';
    row-gap: 10px;
    padding: 12px;
  }
}
</style>

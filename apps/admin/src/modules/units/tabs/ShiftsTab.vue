<script setup lang="ts">
// Horários (spec 009b): um cartão, uma linha por dia, Salvar semana na barra presa no rodapé.
import { computed, reactive, ref, watch } from 'vue';
import { api } from '../../../boot/api';
import LeaveDialog from '../../../components/LeaveDialog.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { useLeaveGuard } from '../../../composables/useLeaveGuard';
import {
  copyToAllDays,
  crossesMidnight,
  isAllDay,
  setDayOpen,
  toShifts,
  toWeekForm,
  weekDirty,
  WEEKDAYS,
  type WeekForm,
} from '../shifts-form';
import type { UnitOperationState } from '../useUnitOperation';

const props = defineProps<{ unitId: string; state: UnitOperationState }>();
const { operation, saving, error, canManage, save } = props.state;

const MAX_ROWS = 3;
const week = reactive<{ days: WeekForm }>({ days: toWeekForm([]) });

// Só volta ao gravado quando os turnos gravados mudam: salvar outra aba não apaga a edição.
watch(
  () => JSON.stringify(operation.value?.shifts ?? []),
  () => {
    week.days = toWeekForm(operation.value?.shifts ?? []);
  },
  { immediate: true },
);

const dirty = computed(() =>
  operation.value && canManage.value ? weekDirty(operation.value.shifts, week.days) : false,
);
const { leaveOpen, answer } = useLeaveGuard(dirty);

/** Um turno novo já com horas válidas, para o dono só ajustar. */
const addRow = (day: number) => week.days[day]?.push({ opens: '18:00', closes: '23:00' });
const removeRow = (day: number, index: number) => week.days[day]?.splice(index, 1);
const copyDay = (day: number) => {
  week.days = copyToAllDays(week.days, day);
};
const toggleDay = (day: number, open: boolean) => setDayOpen(week.days, day, open);

function discard() {
  week.days = toWeekForm(operation.value?.shifts ?? []);
  formError.value = null;
}

const formError = ref<string | null>(null);

async function submit() {
  const shifts = toShifts(week.days);
  if (typeof shifts === 'string') {
    formError.value = `${shifts}.`;
    return;
  }
  formError.value = null;
  await save(() => api.putUnitShifts(props.unitId, { shifts }), 'Semana salva.');
}
</script>

<template>
  <div>
    <FfNotice v-if="formError && !error" tone="error">{{ formError }}</FfNotice>

    <FfCard
      title="Semana de atendimento"
      description="Quando a loja recebe pedidos. Fora desses horários, a loja aparece fechada para o cliente."
    >
      <p v-if="operation?.shifts.length === 0" class="shifts__empty">
        Sem nenhum turno, a unidade fica sempre fechada.
      </p>

      <div class="shifts">
        <div
          v-for="(name, day) in WEEKDAYS"
          :key="name"
          class="day"
          role="group"
          :aria-label="name"
        >
          <div class="day__head">
            <span class="day__name">{{ name }}</span>
            <q-toggle
              v-if="canManage"
              :model-value="(week.days[day] ?? []).length > 0"
              color="primary"
              label="Abre neste dia"
              @update:model-value="toggleDay(day, $event)"
            />
          </div>

          <div class="day__body">
            <p v-if="(week.days[day] ?? []).length === 0" class="day__closed">Fechado</p>
            <div v-for="(row, index) in week.days[day]" :key="index" class="shift">
              <q-input
                v-model="row.opens"
                type="time"
                outlined
                class="shift__time"
                :aria-label="`Abre, turno ${index + 1}`"
                :disable="!canManage"
              />
              <span class="shift__until">até</span>
              <q-input
                v-model="row.closes"
                type="time"
                outlined
                class="shift__time"
                :aria-label="`Fecha, turno ${index + 1}`"
                :disable="!canManage"
              />
              <div class="shift__tail">
                <FfTag v-if="isAllDay(row)" class="shift__tag" tone="primary" label="24 horas" />
                <FfTag
                  v-else-if="crossesMidnight(row)"
                  class="shift__tag"
                  tone="neutral"
                  label="vira o dia"
                />
                <FfButton
                  v-if="canManage"
                  class="shift__remove"
                  variant="text"
                  compact
                  icon-only
                  icon="delete"
                  :aria-label="`Remover turno ${index + 1} de ${name}`"
                  @click="removeRow(day, index)"
                />
              </div>
            </div>
            <div v-if="canManage" class="day__actions">
              <FfButton
                v-if="(week.days[day] ?? []).length < MAX_ROWS"
                variant="text"
                compact
                label="+ turno"
                @click="addRow(day)"
              />
              <FfButton
                v-if="(week.days[day] ?? []).length > 0"
                variant="text"
                compact
                label="Copiar para todos os dias"
                @click="copyDay(day)"
              />
            </div>
          </div>
        </div>
      </div>
    </FfCard>

    <FfSaveBar
      v-if="canManage"
      save-label="Salvar semana"
      :dirty="dirty"
      :saving="saving"
      @save="submit"
      @discard="discard"
    />

    <LeaveDialog v-model="leaveOpen" @answer="answer" />
  </div>
</template>

<style scoped>
.shifts__empty {
  margin: 0;
  color: var(--ff-text-3);
}

.shifts {
  display: flex;
  flex-direction: column;
}

.day {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 8px 16px;
  padding: 16px 0;
  border-top: 1px solid var(--ff-divider);
}

.day:first-child {
  border-top: 0;
  padding-top: 0;
}

.day__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
}

.day__name {
  font-size: 16px;
  font-weight: 700;
  text-transform: capitalize;
}

.day__body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.day__closed {
  margin: 0;
  color: var(--ff-text-3);
}

.shift {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 10px;
  align-items: center;
}

.shift__time {
  width: 140px;
}

.shift__time :deep(.q-field__control) {
  height: 48px;
  min-height: 48px;
  background: var(--ff-surface);
}

.shift__tail {
  display: flex;
  gap: 8px;
  align-items: center;
}

.shift__until {
  color: var(--ff-text-3);
}

.day__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
}

@media (max-width: 599px) {
  .day {
    grid-template-columns: minmax(0, 1fr);
  }

  .day__head {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }

  .shift {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto;
    gap: 8px;
  }

  .shift__time {
    width: auto;
  }

  .shift__tail {
    display: contents;
  }

  .shift__tag {
    grid-row: 2;
    grid-column: 1 / -1;
    justify-self: start;
  }
}
</style>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { api } from '../../../boot/api';
import {
  copyToAllDays,
  crossesMidnight,
  isAllDay,
  toShifts,
  toWeekForm,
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

/** Um turno novo já com horas válidas, para o dono só ajustar. */
const addRow = (day: number) => week.days[day]?.push({ opens: '18:00', closes: '23:00' });
const removeRow = (day: number, index: number) => week.days[day]?.splice(index, 1);
const copyDay = (day: number) => {
  week.days = copyToAllDays(week.days, day);
};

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
  <q-form @submit="submit">
    <q-banner v-if="formError && !error" class="bg-red-1 text-negative q-mb-md" role="alert">
      {{ formError }}
    </q-banner>
    <p v-if="operation?.shifts.length === 0" class="text-caption">
      Sem nenhum turno, a unidade fica sempre fechada.
    </p>

    <q-list bordered separator>
      <q-item v-for="(name, day) in WEEKDAYS" :key="name" role="group" :aria-label="name">
        <q-item-section top class="col-2 text-capitalize text-weight-medium">
          {{ name }}
        </q-item-section>
        <q-item-section>
          <p v-if="(week.days[day] ?? []).length === 0" class="text-caption q-my-sm">Fechado</p>
          <div
            v-for="(row, index) in week.days[day]"
            :key="index"
            class="row items-center q-gutter-sm q-mb-xs"
          >
            <q-input
              v-model="row.opens"
              type="time"
              dense
              outlined
              :aria-label="`Abre, turno ${index + 1}`"
              :disable="!canManage"
              style="width: 9rem"
            />
            <span>até</span>
            <q-input
              v-model="row.closes"
              type="time"
              dense
              outlined
              :aria-label="`Fecha, turno ${index + 1}`"
              :disable="!canManage"
              style="width: 9rem"
            />
            <q-badge v-if="isAllDay(row)" color="primary" label="24 horas" />
            <q-badge v-else-if="crossesMidnight(row)" color="secondary" label="vira o dia" />
            <q-btn
              v-if="canManage"
              flat
              round
              icon="delete"
              :aria-label="`Remover turno ${index + 1} de ${name}`"
              @click="removeRow(day, index)"
            />
          </div>
          <div v-if="canManage" class="row q-gutter-sm">
            <q-btn
              v-if="(week.days[day] ?? []).length < MAX_ROWS"
              flat
              dense
              label="+ turno"
              @click="addRow(day)"
            />
            <q-btn
              v-if="(week.days[day] ?? []).length > 0"
              flat
              dense
              label="Copiar para todos os dias"
              @click="copyDay(day)"
            />
          </div>
        </q-item-section>
      </q-item>
    </q-list>

    <div v-if="canManage" class="row justify-end q-mt-md">
      <q-btn type="submit" color="primary" label="Salvar semana" :loading="saving" />
    </div>
  </q-form>
</template>

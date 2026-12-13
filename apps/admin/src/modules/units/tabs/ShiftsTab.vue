<script setup lang="ts">
// Horários (spec 024a): uma semana padrão em largura inteira, um dia por linha, barra de salvar presa.
import { computed, reactive, ref, watch } from 'vue';
import { api } from '../../../boot/api';
import LeaveDialog from '../../../components/LeaveDialog.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import { useLeaveGuard } from '../../../composables/useLeaveGuard';
import { useActiveUnitStore } from '../../../stores/active-unit';
import CopyDaysDialog from '../components/CopyDaysDialog.vue';
import ShiftDayRow from '../components/ShiftDayRow.vue';
import ShiftsEmptyState from '../components/ShiftsEmptyState.vue';
import {
  applyTemplate,
  copyDays,
  dayErrors,
  localNow,
  setDayOpen,
  TEMPLATES,
  toShifts,
  toWeekForm,
  weekDirty,
  weeklySummary,
  WEEKDAYS,
  type EmptyChoice,
  type ShiftRow,
  type TemplateId,
  type WeekForm,
} from '../shifts-form';
import type { UnitOperationState } from '../useUnitOperation';

const props = defineProps<{ unitId: string; state: UnitOperationState }>();
const { operation, saving, error, canManage, save } = props.state;
const activeUnit = useActiveUnitStore();

const MAX_ROWS = 3;
const week = reactive<{ days: WeekForm }>({ days: toWeekForm([]) });
/** Os turnos dos dias desligados nesta sessão: religar os devolve. */
const kept = new Map<number, ShiftRow[]>();
/** O dono já escolheu um ponto de partida (modelo ou "Do zero"): o estado vazio some. */
const started = ref(false);

// Só volta ao gravado quando os turnos gravados mudam: salvar outra aba não apaga a edição.
watch(
  () => JSON.stringify(operation.value?.shifts ?? []),
  () => {
    week.days = toWeekForm(operation.value?.shifts ?? []);
    kept.clear();
  },
  { immediate: true },
);

const dirty = computed(() =>
  operation.value && canManage.value ? weekDirty(operation.value.shifts, week.days) : false,
);
const { leaveOpen, answer } = useLeaveGuard(dirty);

const showEmpty = computed(
  () =>
    canManage.value &&
    operation.value !== null &&
    operation.value.shifts.length === 0 &&
    !started.value &&
    week.days.every((rows) => rows.length === 0),
);

const errors = computed(() => dayErrors(week.days));
const summary = computed(() => weeklySummary(week.days));
const timeZone = computed(() => operation.value?.status.timeZone ?? 'America/Sao_Paulo');
/** Recalculado a cada render do dia; a tela não precisa de relógio vivo. */
const now = computed(() => localNow(timeZone.value, new Date()));

const addRow = (day: number) => week.days[day]?.push({ opens: '18:00', closes: '23:00' });
const removeRow = (day: number, index: number) => week.days[day]?.splice(index, 1);
const toggleDay = (day: number, open: boolean) => setDayOpen(week.days, day, open, kept);
const clearDay = (day: number) => week.days[day]?.splice(0);
function updateTime(day: number, index: number, field: 'opens' | 'closes', value: string) {
  const row = week.days[day]?.[index];
  if (row) row[field] = value;
}

const copyOpen = ref(false);
const copySource = ref(1);
function askCopy(day: number) {
  copySource.value = day;
  copyOpen.value = true;
}
function copy(from: number, to: number[]) {
  week.days = copyDays(week.days, from, to);
  copyOpen.value = false;
}

/** Aplicar modelo substitui a semana do formulário; só o Salvar grava. */
function useTemplate(id: TemplateId) {
  week.days = applyTemplate(id);
  kept.clear();
  started.value = true;
}
function startFrom(choice: EmptyChoice) {
  if (choice !== 'blank') week.days = applyTemplate(choice);
  started.value = true;
}

function discard() {
  week.days = toWeekForm(operation.value?.shifts ?? []);
  kept.clear();
  started.value = false;
  formError.value = null;
}

const formError = ref<string | null>(null);

async function submit() {
  const firstDay = errors.value.findIndex((message) => message !== null);
  if (firstDay >= 0) {
    formError.value = `${WEEKDAYS[firstDay]}: ${errors.value[firstDay]}.`;
    return;
  }
  const shifts = toShifts(week.days);
  if (typeof shifts === 'string') {
    formError.value = `${shifts}.`;
    return;
  }
  formError.value = null;
  const saved = await save(() => api.putUnitShifts(props.unitId, { shifts }), 'Semana salva.');
  // A pílula do cabeçalho e o ponto do menu leem a unidade ativa.
  if (saved) await activeUnit.load();
}
</script>

<template>
  <div>
    <FfNotice v-if="formError && !error" tone="error">{{ formError }}</FfNotice>

    <ShiftsEmptyState v-if="showEmpty" @continue="startFrom" />

    <FfCard v-else title="Semana padrão">
      <template #actions>
        <div class="shifts__tools">
          <span class="shifts__summary">{{ summary }}</span>
          <template v-if="canManage">
            <q-btn label="Copiar horários" @click="askCopy(1)" outline no-caps />
            <q-btn-dropdown label="Aplicar modelo" outline no-caps>
              <q-list>
                <q-item
                  v-for="template in TEMPLATES"
                  :key="template.id"
                  v-close-popup
                  clickable
                  @click="useTemplate(template.id)"
                >
                  <q-item-section>
                    <q-item-label>{{ template.label }}</q-item-label>
                    <q-item-label caption>{{ template.description }}</q-item-label>
                  </q-item-section>
                </q-item>
              </q-list>
            </q-btn-dropdown>
          </template>
        </div>
      </template>

      <div class="shifts">
        <div class="shifts__head" aria-hidden="true">
          <span>Dia</span>
          <span>Aberto</span>
          <span>Turnos</span>
          <span class="shifts__hours"><i>06h</i><i>12h</i><i>18h</i><i>00h</i><i>06h</i></span>
          <span />
        </div>
        <ShiftDayRow
          v-for="(name, day) in WEEKDAYS"
          :key="name"
          :name="name"
          :rows="week.days[day] ?? []"
          :today="now.weekday === day"
          :now-minute="now.minute"
          :error="errors[day] ?? null"
          :can-manage="canManage"
          :max-rows="MAX_ROWS"
          @toggle="toggleDay(day, $event)"
          @update-time="(index, field, value) => updateTime(day, index, field, value)"
          @add="addRow(day)"
          @remove="removeRow(day, $event)"
          @copy="askCopy(day)"
          @clear="clearDay(day)"
        />
      </div>

      <p class="shifts__footer">
        Um dia só fica aberto se tiver turno. Turnos que passam da meia-noite contam para o dia em
        que começam.
      </p>
    </FfCard>

    <FfSaveBar
      v-if="canManage"
      save-label="Salvar alterações"
      :dirty="dirty"
      :saving="saving"
      @save="submit"
      @discard="discard"
    />

    <CopyDaysDialog v-model="copyOpen" :source="copySource" @confirm="copy" />
    <LeaveDialog v-model="leaveOpen" @answer="answer" />
  </div>
</template>

<style scoped>
.shifts {
  --shifts-cols: 150px 72px minmax(0, 1fr) minmax(0, 280px) 40px;

  display: flex;
  flex-direction: column;
  margin-inline: -24px;
}

.shifts__tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
}

.shifts__summary {
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--ff-text-secondary);
}

.shifts__head {
  display: grid;
  grid-template-columns: var(--shifts-cols);
  column-gap: 16px;
  padding: 0 16px 8px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ff-text-3);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.shifts__hours {
  display: flex;
  justify-content: space-between;
  font-style: normal;
}

.shifts__hours i {
  font-style: normal;
}

.shifts__footer {
  margin: 0;
  font-size: 13px;
  color: var(--ff-text-3);
}

@media (max-width: 900px) {
  .shifts__head {
    display: none;
  }
}

@media (max-width: 599px) {
  .shifts {
    margin-inline: -16px;
  }
}
</style>

<script setup lang="ts">
// Copiar os turnos de um dia para outros dias. Só mexe no formulário; quem grava é a barra.
import { ref, watch } from 'vue';
import { WEEKDAYS } from '../shifts-form';

const props = defineProps<{ modelValue: boolean; source: number }>();
const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  confirm: [from: number, to: number[]];
}>();

const from = ref(props.source);
const targets = ref<number[]>([]);

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    from.value = props.source;
    targets.value = [];
  },
);

const sources = WEEKDAYS.map((label, value) => ({ label, value }));
const destinations = () => sources.filter((item) => item.value !== from.value);
</script>

<template>
  <q-dialog :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)">
    <q-card class="copy">
      <q-card-section>
        <h2 class="copy__title">Copiar horários</h2>
      </q-card-section>
      <q-card-section class="copy__body">
        <q-select
          v-model="from"
          :options="sources"
          emit-value
          map-options
          outlined
          stack-label
          label="Copiar de"
          hide-bottom-space
        />
        <div class="copy__label">Para</div>
        <q-option-group v-model="targets" :options="destinations()" type="checkbox" />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn label="Voltar" @click="emit('update:modelValue', false)" outline no-caps />
        <q-btn
          label="Copiar"
          :disable="targets.length === 0"
          @click="emit('confirm', from, targets)"
          color="primary"
          unelevated
          no-caps
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.copy {
  width: min(420px, 92vw);
  border-radius: var(--ff-radius-card);
}

.copy__title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.copy__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.copy__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-3);
}

.copy :deep(.q-option-group) {
  text-transform: capitalize;
}
</style>

<script setup lang="ts">
// Os horários da semana e as formas de pagamento da unidade, em camada (spec 005, seção 11; spec 003, 7.1).
import type { PublicStore } from '@foodflow/contracts';
import { paymentNames, weekRows } from '@foodflow/store-core';
import { computed } from 'vue';
import UiLayer from '../../../ui/UiLayer.vue';

const props = defineProps<{ modelValue: boolean; unit: PublicStore['units'][number] }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const rows = computed(() => weekRows(props.unit.week, new Date(), props.unit.status.timeZone));
const payments = computed(() => paymentNames(props.unit.payments));
</script>

<template>
  <UiLayer
    :model-value="modelValue"
    title="Horários e pagamento"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <dl class="hours__week">
      <template v-for="row in rows" :key="row.label">
        <dt>{{ row.label }}</dt>
        <dd>{{ row.text }}</dd>
      </template>
    </dl>
    <p v-if="payments.length > 0" class="hours__payments">Aceitamos: {{ payments.join(', ') }}</p>
  </UiLayer>
</template>

<style scoped>
.hours__week {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--ff-space-2) var(--ff-space-4);
  margin: 0;
  font-size: 16px;
  line-height: 24px;
}
.hours__week dt {
  color: var(--ff-ink-2);
}
.hours__week dd {
  margin: 0;
  color: var(--ff-ink);
}
.hours__payments {
  margin: var(--ff-space-4) 0 0;
  padding-top: var(--ff-space-4);
  border-top: 1px solid var(--ff-line);
  font-size: 16px;
  line-height: 24px;
}
</style>

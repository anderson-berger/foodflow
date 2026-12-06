<script setup lang="ts">
import { symRoundedClose } from '@quasar/extras/material-symbols-rounded';
// Os horários da semana e as formas de pagamento da unidade (spec 005, seção 11).
import type { PublicStore } from '@foodflow/contracts';
import { paymentNames, weekRows } from '@foodflow/store-core';
import { computed } from 'vue';

const props = defineProps<{ modelValue: boolean; unit: PublicStore['units'][number] }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const rows = computed(() => weekRows(props.unit.week, new Date()));
const payments = computed(() => paymentNames(props.unit.payments));
</script>

<template>
  <q-dialog :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)">
    <q-card class="hours">
      <q-card-section class="row items-start justify-between no-wrap">
        <p class="hours__title">Horários e pagamento</p>
        <q-btn v-close-popup flat round dense :icon="symRoundedClose" aria-label="Fechar" />
      </q-card-section>
      <q-card-section class="q-pt-none">
        <dl class="hours__week">
          <template v-for="row in rows" :key="row.label">
            <dt>{{ row.label }}</dt>
            <dd>{{ row.text }}</dd>
          </template>
        </dl>
        <p v-if="payments.length > 0" class="hours__payments">
          Aceitamos: {{ payments.join(', ') }}
        </p>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.hours {
  width: 100%;
  max-width: 420px;
}

.hours__title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
}

.hours__week {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 16px;
  margin: 0;
}

.hours__week dd {
  margin: 0;
}

.hours__payments {
  margin: 16px 0 0;
}
</style>

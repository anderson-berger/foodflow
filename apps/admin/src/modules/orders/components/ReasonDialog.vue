<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { REASON_PRESETS } from '../order-actions';

const OTHER = 'other';
const props = defineProps<{ modelValue: boolean; title: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; confirm: [reason: string] }>();

const choice = ref<string | null>(null);
const custom = ref('');
const options = [
  ...REASON_PRESETS.map((label) => ({ label, value: label })),
  { label: 'Outro motivo', value: OTHER },
];

const reason = computed(() =>
  choice.value === OTHER ? custom.value.trim() : (choice.value ?? ''),
);
const valid = computed(() => reason.value.length >= 3 && reason.value.length <= 200);

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      choice.value = null;
      custom.value = '';
    }
  },
);
</script>

<template>
  <q-dialog :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)">
    <q-card style="min-width: 20rem">
      <q-card-section class="text-h6">{{ title }}</q-card-section>
      <q-card-section class="q-pt-none">
        <q-option-group v-model="choice" :options="options" type="radio" />
        <q-input
          v-if="choice === OTHER"
          v-model="custom"
          label="Motivo"
          outlined
          dense
          autofocus
          counter
          maxlength="200"
        />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat label="Voltar" @click="emit('update:modelValue', false)" />
        <q-btn
          flat
          color="negative"
          label="Confirmar"
          :disable="!valid"
          @click="emit('confirm', reason)"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

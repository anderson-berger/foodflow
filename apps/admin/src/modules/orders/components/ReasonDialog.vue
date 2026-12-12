<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import FfField from '../../../components/ui/FfField.vue';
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
    <q-card class="reason">
      <q-card-section>
        <h2 class="reason__title">{{ title }}</h2>
      </q-card-section>
      <q-card-section class="reason__body">
        <q-option-group v-model="choice" :options="options" type="radio" />
        <FfField v-if="choice === OTHER" label="Motivo" help="De 3 a 200 letras.">
          <template #default="{ id }">
            <q-input v-model="custom" :for="id" outlined autofocus counter maxlength="200" />
          </template>
        </FfField>
      </q-card-section>
      <q-card-actions align="right" class="reason__actions">
        <q-btn
          class="ff-btn"
          label="Voltar"
          @click="emit('update:modelValue', false)"
          outline
          no-caps
        />
        <q-btn
          class="ff-btn"
          label="Confirmar"
          :disable="!valid"
          @click="emit('confirm', reason)"
          flat
          no-caps
          color="negative"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.reason {
  width: min(440px, 92vw);
  border-radius: var(--ff-radius-card);
}

.reason__title {
  line-height: 1.3;
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.reason__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.reason__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}
</style>

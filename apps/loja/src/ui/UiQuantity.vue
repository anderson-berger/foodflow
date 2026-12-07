<script setup lang="ts">
// Quantidade com − e + e limites (spec 003, 6.4).
import { symRoundedAdd, symRoundedRemove } from '@quasar/extras/material-symbols-rounded';
import UiIconButton from './UiIconButton.vue';

const model = defineModel<number>({ required: true });
const {
  min = 1,
  max = 50,
  disabled = false,
} = defineProps<{ min?: number; max?: number; label: string; disabled?: boolean }>();
</script>

<template>
  <div class="ui-quantity" role="group" :aria-label="label">
    <UiIconButton
      :icon="symRoundedRemove"
      label="Diminuir"
      :disabled="disabled || model <= min"
      @click="model = Math.max(min, model - 1)"
    />
    <output class="ui-quantity__value" aria-live="polite">{{ model }}</output>
    <UiIconButton
      :icon="symRoundedAdd"
      label="Aumentar"
      :disabled="disabled || model >= max"
      @click="model = Math.min(max, model + 1)"
    />
  </div>
</template>

<style scoped>
.ui-quantity {
  display: inline-flex;
  align-items: center;
  height: 44px;
  border: 1px solid var(--ff-field-border);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface);
}
.ui-quantity :deep(.ui-icon-button) {
  border: 0;
  background: transparent;
  height: 42px;
}
.ui-quantity__value {
  min-width: 32px;
  text-align: center;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
</style>

<script setup lang="ts">
// Área de texto com contador (spec 003, 6.4).
import { symRoundedError } from '@quasar/extras/material-symbols-rounded';
import { QIcon } from 'quasar';
import { computed, useId } from 'vue';

const model = defineModel<string>({ required: true });
const props = withDefaults(
  defineProps<{
    label: string;
    name?: string;
    maxlength: number;
    rows?: number;
    placeholder?: string;
    autocomplete?: string;
    error?: string;
    hint?: string;
    disabled?: boolean;
  }>(),
  { rows: 3 },
);

const id = useId();
const errorId = `${id}-error`;
const hintId = `${id}-hint`;
const counterId = `${id}-counter`;
const describedBy = computed(() =>
  [props.error ? errorId : '', props.hint ? hintId : '', counterId].filter(Boolean).join(' '),
);
</script>

<template>
  <div class="ui-textarea">
    <label :for="id" class="ui-textarea__label">{{ label }}</label>
    <textarea
      :id="id"
      v-model="model"
      class="ui-textarea__input"
      :class="{ 'ui-textarea__input--error': error }"
      :name="name"
      :rows="rows"
      :placeholder="placeholder"
      :autocomplete="autocomplete"
      :maxlength="maxlength"
      :disabled="disabled"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
    ></textarea>
    <p v-if="error" :id="errorId" class="ui-textarea__error">
      <QIcon :name="symRoundedError" size="18px" aria-hidden="true" />
      <span>{{ error }}</span>
    </p>
    <p v-if="hint" :id="hintId" class="ui-textarea__hint">{{ hint }}</p>
    <p :id="counterId" class="ui-textarea__counter">{{ model.length }}/{{ maxlength }}</p>
  </div>
</template>

<style scoped>
.ui-textarea {
  display: grid;
  gap: var(--ff-space-1);
}
.ui-textarea__label {
  font-size: 14px;
  font-weight: 500;
  color: var(--ff-ink);
}
.ui-textarea__input {
  box-sizing: border-box;
  width: 100%;
  min-height: 48px;
  padding: var(--ff-space-3);
  border: 1px solid var(--ff-field-border);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface);
  color: var(--ff-ink);
  font: inherit;
  font-size: 16px;
  resize: vertical;
}
.ui-textarea__input:focus {
  border: 2px solid var(--ff-primary);
  padding: calc(var(--ff-space-3) - 1px);
}
.ui-textarea__input--error {
  border-color: var(--ff-error);
}
.ui-textarea__input:disabled {
  background: var(--ff-surface-sunken);
  color: var(--ff-ink-2);
  cursor: not-allowed;
}
.ui-textarea__error {
  display: flex;
  align-items: center;
  gap: var(--ff-space-1);
  margin: 0;
  font-size: 14px;
  color: var(--ff-error);
}
.ui-textarea__hint {
  margin: 0;
  font-size: 14px;
  color: var(--ff-ink-2);
}
.ui-textarea__counter {
  margin: 0;
  text-align: right;
  font-size: 14px;
  color: var(--ff-ink-2);
}
</style>

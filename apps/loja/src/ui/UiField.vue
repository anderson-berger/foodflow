<script setup lang="ts">
// Campo de texto com rótulo, dica e erro (spec 003, 6.4).
import { symRoundedError } from '@quasar/extras/material-symbols-rounded';
import { QIcon } from 'quasar';
import { computed, useId } from 'vue';

const model = defineModel<string>({ required: true });
const props = withDefaults(
  defineProps<{
    label: string;
    name?: string;
    type?: 'text' | 'tel' | 'email';
    placeholder?: string;
    autocomplete?: string;
    inputmode?: 'text' | 'tel' | 'email' | 'numeric' | 'decimal' | 'search' | 'url' | 'none';
    maxlength?: number;
    error?: string;
    hint?: string;
    disabled?: boolean;
  }>(),
  { type: 'text' },
);

const id = useId();
const errorId = `${id}-error`;
const hintId = `${id}-hint`;
const describedBy = computed(() => {
  const ids = [props.error ? errorId : '', props.hint ? hintId : ''].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
});
</script>

<template>
  <div class="ui-field">
    <label :for="id" class="ui-field__label">{{ label }}</label>
    <input
      :id="id"
      v-model="model"
      class="ui-field__input"
      :class="{ 'ui-field__input--error': error }"
      :name="name"
      :type="type"
      :placeholder="placeholder"
      :autocomplete="autocomplete"
      :inputmode="inputmode"
      :maxlength="maxlength"
      :disabled="disabled"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
    />
    <p v-if="error" :id="errorId" class="ui-field__error">
      <QIcon :name="symRoundedError" size="18px" aria-hidden="true" />
      <span>{{ error }}</span>
    </p>
    <p v-if="hint" :id="hintId" class="ui-field__hint">{{ hint }}</p>
  </div>
</template>

<style scoped>
.ui-field {
  display: grid;
  gap: var(--ff-space-1);
}
.ui-field__label {
  font-size: 14px;
  font-weight: 500;
  color: var(--ff-ink);
}
.ui-field__input {
  box-sizing: border-box;
  width: 100%;
  height: 48px;
  padding: 0 var(--ff-space-3);
  border: 1px solid var(--ff-field-border);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface);
  color: var(--ff-ink);
  font: inherit;
  font-size: 16px;
}
.ui-field__input:focus {
  border: 2px solid var(--ff-primary);
  padding: 0 calc(var(--ff-space-3) - 1px);
}
.ui-field__input--error {
  border-color: var(--ff-error);
}
.ui-field__input:disabled {
  background: var(--ff-surface-sunken);
  color: var(--ff-ink-2);
  cursor: not-allowed;
}
.ui-field__error {
  display: flex;
  align-items: center;
  gap: var(--ff-space-1);
  margin: 0;
  font-size: 14px;
  color: var(--ff-error);
}
.ui-field__hint {
  margin: 0;
  font-size: 14px;
  color: var(--ff-ink-2);
}
</style>

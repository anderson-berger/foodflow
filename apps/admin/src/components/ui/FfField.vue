<script setup lang="ts">
// Rótulo em cima, ajuda embaixo; o erro ocupa o lugar da ajuda. Sem slot, é um q-input.
import { useId } from 'vue';

defineProps<{
  label: string;
  help?: string;
  error?: string | null | undefined;
  prefix?: string;
  suffix?: string;
  inputmode?: 'text' | 'numeric' | 'decimal' | 'tel' | 'email';
  disable?: boolean;
  type?: 'text' | 'number' | 'tel' | 'email' | 'password';
}>();
const model = defineModel<string | number | null>();
const id = useId();
</script>

<template>
  <div class="ff-field">
    <label class="ff-field__label" :for="id">{{ label }}</label>
    <slot :id="id">
      <q-input
        v-model="model"
        :for="id"
        outlined
        class="ff-field__input"
        :prefix="prefix"
        :suffix="suffix"
        :type="type"
        :inputmode="inputmode"
        :disable="disable"
        :error="!!error"
        hide-bottom-space
        :aria-describedby="error || help ? `${id}-text` : undefined"
      />
    </slot>
    <p v-if="error" :id="`${id}-text`" class="ff-field__text ff-field__text--error" role="alert">
      {{ error }}
    </p>
    <p v-else-if="help" :id="`${id}-text`" class="ff-field__text">{{ help }}</p>
  </div>
</template>

<style scoped>
.ff-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.ff-field__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-secondary);
}

.ff-field__text {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--ff-text-3);
}

.ff-field__text--error {
  color: var(--ff-error);
}

.ff-field__input :deep(.q-field__control),
.ff-field :deep(.q-field--outlined .q-field__control) {
  min-height: 48px;
  height: 48px;
  background: var(--ff-surface);
}

.ff-field__input :deep(.q-field__native),
.ff-field__input :deep(.q-field__prefix),
.ff-field__input :deep(.q-field__suffix) {
  font-size: 15px;
}
</style>

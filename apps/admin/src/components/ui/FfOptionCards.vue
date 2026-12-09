<script setup lang="ts">
// Escolha única em cartões. Teclado: setas mudam a escolha, só a escolhida entra no Tab.
import { ref } from 'vue';

export interface FfOption {
  value: string;
  title: string;
  description?: string;
}

const props = defineProps<{
  options: FfOption[];
  label: string;
  disable?: boolean;
  /** Mostra o `label` em cima, no estilo do rótulo do FfField. */
  showLabel?: boolean;
}>();
const model = defineModel<string>({ required: true });
const buttons = ref<HTMLElement[]>([]);

function choose(value: string) {
  if (!props.disable) model.value = value;
}

function onKey(event: KeyboardEvent, index: number) {
  const forward = ['ArrowRight', 'ArrowDown'].includes(event.key);
  const backward = ['ArrowLeft', 'ArrowUp'].includes(event.key);
  if (!forward && !backward) return;
  event.preventDefault();
  const count = props.options.length;
  const next = (index + (forward ? 1 : -1) + count) % count;
  choose(props.options[next]!.value);
  buttons.value[next]?.focus();
}
</script>

<template>
  <div class="ff-options" role="radiogroup" :aria-label="label">
    <span v-if="showLabel" class="ff-options__label" aria-hidden="true">{{ label }}</span>
    <button
      v-for="(option, index) in options"
      :key="option.value"
      ref="buttons"
      type="button"
      role="radio"
      class="ff-options__item"
      :class="{ 'ff-options__item--on': option.value === model }"
      :aria-checked="option.value === model"
      :tabindex="option.value === model ? 0 : -1"
      :disabled="disable"
      @click="choose(option.value)"
      @keydown="onKey($event, index)"
    >
      <span class="ff-options__title">{{ option.title }}</span>
      <span v-if="option.description" class="ff-options__description">
        {{ option.description }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.ff-options {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.ff-options__label {
  flex: 0 0 100%;
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-secondary);
}

.ff-options__item {
  display: flex;
  flex: 1 1 180px;
  flex-direction: column;
  gap: 4px;
  padding: 16px;
  font: inherit;
  color: var(--ff-text);
  text-align: left;
  cursor: pointer;
  background: var(--ff-surface);
  border: 0;
  border-radius: var(--ff-radius-option);
  box-shadow: inset 0 0 0 1.5px var(--ff-border);
}

.ff-options__item:hover:not(:disabled) {
  background: var(--ff-bg);
}

.ff-options__item:focus-visible {
  outline: 2px solid var(--ff-primary);
  outline-offset: 2px;
}

.ff-options__item:disabled {
  cursor: default;
  opacity: 0.6;
}

.ff-options__item--on {
  background: var(--ff-primary-soft);
  box-shadow: inset 0 0 0 2px var(--ff-primary);
}

.ff-options__title {
  font-size: 15px;
  font-weight: 700;
}

.ff-options__item--on .ff-options__title {
  color: var(--ff-primary);
}

.ff-options__description {
  font-size: 13px;
  line-height: 1.4;
  color: var(--ff-text-3);
}
</style>

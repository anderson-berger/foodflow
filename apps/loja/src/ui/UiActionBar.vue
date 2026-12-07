<script setup lang="ts">
// Barra de ação com o preço vivo: "Adicionar · n" e o total (spec 003, 6.4).
import { symRoundedProgressActivity } from '@quasar/extras/material-symbols-rounded';
import { formatCents } from '@foodflow/store-core';
import { QIcon } from 'quasar';
import { computed } from 'vue';

const props = defineProps<{
  label: string;
  count?: number;
  cents: number;
  disabled?: boolean;
  disabledReason?: string;
  loading?: boolean;
}>();
const emit = defineEmits<{ click: [event: MouseEvent] }>();

const title = computed(() =>
  props.count === undefined ? props.label : `${props.label} · ${props.count}`,
);
const price = computed(() => formatCents(props.cents));

function onClick(event: MouseEvent) {
  if (props.disabled || props.loading) return;
  emit('click', event);
}
</script>

<template>
  <button
    type="button"
    class="ui-action"
    :disabled="disabled || loading"
    :aria-busy="loading ? 'true' : undefined"
    :aria-label="disabled ? undefined : `${title}, ${price}`"
    @click="onClick"
  >
    <template v-if="disabled">{{ disabledReason ?? title }}</template>
    <span v-else class="ui-action__row" :class="{ 'ui-action__hidden': loading }">
      <span>{{ title }}</span>
      <span :key="cents" class="ui-action__price">{{ price }}</span>
    </span>
    <span v-if="loading" class="ui-action__loading">
      <QIcon :name="symRoundedProgressActivity" size="20px" class="ui-action__spinner" />
      Enviando
    </span>
  </button>
</template>

<style scoped>
.ui-action {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 56px;
  padding: 0 var(--ff-space-4);
  border: 0;
  border-radius: var(--ff-radius-md);
  background: var(--ff-primary);
  color: var(--ff-on-primary);
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
  transition:
    background-color var(--ff-duration-state),
    transform var(--ff-duration-state);
}
.ui-action:hover:not(:disabled) {
  background: var(--ff-primary-hover);
}
.ui-action:active:not(:disabled) {
  background: var(--ff-primary-pressed);
  transform: scale(0.98);
}
.ui-action__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}
.ui-action__hidden {
  visibility: hidden;
}
.ui-action__loading {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: var(--ff-space-2);
}
.ui-action__spinner {
  animation: ui-action-spin 1s linear infinite;
}
.ui-action__price {
  font-variant-numeric: tabular-nums;
  animation: ui-action-price var(--ff-duration-price) ease-out;
}
@keyframes ui-action-price {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
@keyframes ui-action-spin {
  to {
    transform: rotate(360deg);
  }
}
.ui-action:disabled {
  cursor: not-allowed;
}
.ui-action[aria-busy='true'] {
  opacity: 1 !important;
  cursor: progress;
}
.ui-action:disabled:not([aria-busy='true']) {
  background: var(--ff-surface-sunken);
  color: var(--ff-ink-2);
}
@media (prefers-reduced-motion: reduce) {
  .ui-action:active:not(:disabled) {
    transform: none;
  }
  .ui-action__spinner {
    animation: none;
  }
  @keyframes ui-action-price {
    from {
      opacity: 0;
    }
  }
}
</style>

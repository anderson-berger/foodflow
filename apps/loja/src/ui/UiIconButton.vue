<script setup lang="ts">
// Botão só com ícone, 44 px (spec 003, 6.4).
import { QIcon } from 'quasar';

withDefaults(
  defineProps<{ icon: string; label: string; variant?: 'primary' | 'plain'; disabled?: boolean }>(),
  { variant: 'plain' },
);
const emit = defineEmits<{ click: [event: MouseEvent] }>();
</script>

<template>
  <button
    type="button"
    class="ui-icon-button"
    :class="`ui-icon-button--${variant}`"
    :aria-label="label"
    :disabled="disabled"
    @click="emit('click', $event)"
  >
    <QIcon :name="icon" size="24px" aria-hidden="true" />
  </button>
</template>

<style scoped>
.ui-icon-button {
  display: inline-grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--ff-radius-pill);
  cursor: pointer;
  transition:
    background-color var(--ff-duration-state),
    transform var(--ff-duration-state);
}
.ui-icon-button--primary {
  background: var(--ff-primary);
  color: var(--ff-on-primary);
}
.ui-icon-button--plain {
  background: var(--ff-surface);
  border-color: var(--ff-line);
  color: var(--ff-ink);
}
.ui-icon-button:active:not(:disabled) {
  transform: scale(0.98);
}
.ui-icon-button:disabled {
  background: var(--ff-surface-sunken);
  color: var(--ff-ink-2);
  cursor: not-allowed;
}
@media (prefers-reduced-motion: reduce) {
  .ui-icon-button:active:not(:disabled) {
    transform: none;
  }
}
</style>

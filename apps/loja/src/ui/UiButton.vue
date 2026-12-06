<script setup lang="ts">
// Botão do Balcão: primário, secundário, terciário e destrutivo (spec 003, 6.4).
import { symRoundedProgressActivity } from '@quasar/extras/material-symbols-rounded';
import { QIcon } from 'quasar';

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'tertiary' | 'destructive';
    type?: 'button' | 'submit';
    loading?: boolean;
    disabled?: boolean;
    block?: boolean;
  }>(),
  { variant: 'primary', type: 'button' },
);
const emit = defineEmits<{ click: [event: MouseEvent] }>();

function onClick(event: MouseEvent) {
  if (props.disabled || props.loading) return;
  emit('click', event);
}
</script>

<template>
  <button
    :type="type"
    class="ui-button"
    :class="[`ui-button--${variant}`, { 'ui-button--block': block }]"
    :disabled="disabled || loading"
    :aria-busy="loading ? 'true' : undefined"
    @click="onClick"
  >
    <span class="ui-button__label" :class="{ 'ui-button__hidden': loading }"><slot /></span>
    <span class="ui-button__loading" :class="{ 'ui-button__hidden': !loading }">
      <QIcon :name="symRoundedProgressActivity" size="20px" class="ui-button__spinner" />
      Enviando
    </span>
  </button>
</template>

<style scoped>
.ui-button {
  display: inline-grid;
  place-items: center;
  min-height: 48px;
  min-width: 44px;
  padding: 0 var(--ff-space-4);
  border: 1.5px solid transparent;
  border-radius: var(--ff-radius-md);
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
  transition:
    background-color var(--ff-duration-state),
    transform var(--ff-duration-state);
}
.ui-button--block {
  display: grid;
  width: 100%;
}
.ui-button__label,
.ui-button__loading {
  grid-area: 1 / 1;
  display: inline-flex;
  align-items: center;
  gap: var(--ff-space-2);
}
.ui-button__hidden {
  visibility: hidden;
}
.ui-button__spinner {
  animation: ui-button-spin 1s linear infinite;
}
@keyframes ui-button-spin {
  to {
    transform: rotate(360deg);
  }
}
.ui-button--primary {
  background: var(--ff-primary);
  color: var(--ff-on-primary);
}
.ui-button--primary:hover {
  background: var(--ff-primary-hover);
}
.ui-button--primary:active {
  background: var(--ff-primary-pressed);
}
.ui-button--secondary {
  background: var(--ff-surface);
  border-color: var(--ff-ink);
  color: var(--ff-ink);
}
.ui-button--tertiary {
  background: transparent;
  color: var(--ff-primary);
  text-decoration: underline;
}
.ui-button--destructive {
  background: transparent;
  color: var(--ff-error);
}
.ui-button:active:not(:disabled) {
  transform: scale(0.98);
}
.ui-button:disabled {
  cursor: not-allowed;
}
.ui-button[aria-busy='true'] {
  /* Loading mantém a cor do variante; o Quasar põe opacidade em [disabled]. */
  opacity: 1 !important;
  cursor: progress;
}
.ui-button:disabled:not([aria-busy='true']) {
  background: var(--ff-surface-sunken);
  border-color: transparent;
  color: var(--ff-ink-2);
}
@media (prefers-reduced-motion: reduce) {
  .ui-button:active:not(:disabled) {
    transform: none;
  }
  .ui-button__spinner {
    animation: none;
  }
}
</style>

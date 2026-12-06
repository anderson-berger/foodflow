<script setup lang="ts">
// Lugar do toast na tela, anunciado ao leitor de tela (spec 003, 6.4).
import { symRoundedCheck } from '@quasar/extras/material-symbols-rounded';
import { QIcon } from 'quasar';
import { toastState, useToast } from './toast';

const { dismiss } = useToast();

function onAction() {
  const current = toastState.value;
  dismiss();
  current?.onAction?.();
}
</script>

<template>
  <div class="ui-toast-host" role="status" aria-live="polite">
    <div v-if="toastState" :key="toastState.id" class="ui-toast">
      <QIcon :name="symRoundedCheck" size="20px" aria-hidden="true" />
      <span class="ui-toast__message">{{ toastState.message }}</span>
      <button
        v-if="toastState.actionLabel"
        type="button"
        class="ui-toast__action"
        @click="onAction"
      >
        {{ toastState.actionLabel }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.ui-toast-host {
  position: fixed;
  right: var(--ff-space-4);
  bottom: 88px;
  left: var(--ff-space-4);
  z-index: 9000;
  display: flex;
  justify-content: center;
  pointer-events: none;
}
.ui-toast {
  display: flex;
  align-items: center;
  gap: var(--ff-space-3);
  max-width: 100%;
  padding: var(--ff-space-2) var(--ff-space-4);
  border-radius: var(--ff-radius-md);
  background: var(--ff-ink);
  box-shadow: var(--ff-shadow-lg);
  color: var(--ff-surface);
  font-size: 14px;
  pointer-events: auto;
}
.ui-toast__action {
  min-width: 44px;
  min-height: 44px;
  padding: 0 var(--ff-space-2);
  border: 0;
  background: transparent;
  color: var(--ff-primary-soft);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
@media (min-width: 1024px) {
  .ui-toast-host {
    bottom: var(--ff-space-5);
  }
}
</style>

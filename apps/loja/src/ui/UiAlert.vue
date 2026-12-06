<script setup lang="ts">
// Alerta de erro ou informação, com ícone (spec 003, 6.4).
import { symRoundedError, symRoundedInfo } from '@quasar/extras/material-symbols-rounded';
import { QIcon } from 'quasar';

defineProps<{ kind: 'error' | 'info' }>();
</script>

<template>
  <div class="ui-alert" :class="`ui-alert--${kind}`" :role="kind === 'error' ? 'alert' : 'status'">
    <QIcon
      class="ui-alert__icon"
      :name="kind === 'error' ? symRoundedError : symRoundedInfo"
      size="24px"
      aria-hidden="true"
    />
    <div class="ui-alert__text"><slot /></div>
    <div v-if="$slots.action" class="ui-alert__action"><slot name="action" /></div>
  </div>
</template>

<style scoped>
.ui-alert {
  display: flex;
  align-items: flex-start;
  gap: var(--ff-space-3);
  padding: var(--ff-space-3) var(--ff-space-4);
  border-radius: var(--ff-radius-md);
  font-size: 14px;
  line-height: 20px;
}
.ui-alert--error {
  background: var(--ff-error-soft);
  color: var(--ff-error);
}
.ui-alert--info {
  border: 1px solid var(--ff-line);
  background: var(--ff-surface);
  color: var(--ff-ink);
}
.ui-alert--info .ui-alert__icon {
  color: var(--ff-info);
}
.ui-alert__text {
  flex: 1;
  min-width: 0;
}
</style>

<script setup lang="ts">
// Aviso da tela. O erro anuncia com role="alert"; os outros, com status.
withDefaults(defineProps<{ tone?: 'info' | 'attention' | 'error' }>(), { tone: 'info' });
</script>

<template>
  <div
    class="ff-notice"
    :class="`ff-notice--${tone}`"
    :role="tone === 'error' ? 'alert' : 'status'"
  >
    <div class="ff-notice__text"><slot /></div>
    <div v-if="$slots.action" class="ff-notice__action"><slot name="action" /></div>
  </div>
</template>

<style scoped>
.ff-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 14px 18px;
  margin-bottom: 16px;
  font-size: 15px;
  line-height: 1.45;
  border-radius: var(--ff-radius-option);
}

.ff-notice__text {
  flex: 1 1 240px;
  min-width: 0;
}

.ff-notice--info {
  color: var(--ff-text);
  background: var(--ff-primary-soft);
}

.ff-notice--attention {
  color: var(--ff-warning);
  background: var(--ff-warning-bg);
}

.ff-notice--error {
  color: var(--ff-error);
  background: var(--ff-error-bg);
}
</style>

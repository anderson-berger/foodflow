<script setup lang="ts">
// Selo com ponto e palavra: nunca só cor.
withDefaults(
  defineProps<{
    tone?: 'success' | 'attention' | 'error' | 'neutral' | 'primary';
    label: string;
  }>(),
  { tone: 'neutral' },
);
</script>

<template>
  <span class="ff-tag" :class="`ff-tag--${tone}`">
    <span class="ff-tag__dot" aria-hidden="true" />
    {{ label }}
  </span>
</template>

<style scoped>
.ff-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  border-radius: 999px;
}

.ff-tag__dot {
  width: 8px;
  height: 8px;
  background: currentcolor;
  border-radius: 50%;
}

.ff-tag--success {
  color: var(--ff-success);
  background: var(--ff-success-bg);
}

.ff-tag--success .ff-tag__dot {
  background: var(--ff-success-dot);
}

.ff-tag--attention {
  color: var(--ff-warning);
  background: var(--ff-warning-bg);
}

.ff-tag--attention .ff-tag__dot {
  background: var(--ff-warning-dot);
}

.ff-tag--error {
  color: var(--ff-error);
  background: var(--ff-error-bg);
}

.ff-tag--error .ff-tag__dot {
  background: var(--ff-error-dot);
}

.ff-tag--neutral {
  color: var(--ff-text-secondary);
  background: var(--ff-divider);
}

.ff-tag--neutral .ff-tag__dot {
  background: var(--ff-text-3);
}

.ff-tag--primary {
  color: var(--ff-primary);
  background: var(--ff-primary-soft);
}
</style>

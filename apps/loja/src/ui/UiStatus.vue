<script setup lang="ts">
// Pílula de aberto ou fechado, com ponto e texto (spec 003, 6.4).
defineProps<{ open: boolean }>();
</script>

<template>
  <span class="ui-status" :class="open ? 'ui-status--open' : 'ui-status--closed'">
    <span class="ui-status__dot" aria-hidden="true"></span>
    <slot />
  </span>
</template>

<style scoped>
.ui-status {
  display: inline-flex;
  align-items: center;
  gap: var(--ff-space-2);
  padding: var(--ff-space-1) var(--ff-space-3);
  border-radius: var(--ff-radius-pill);
  font-size: 14px;
  font-weight: 500;
}
.ui-status__dot {
  width: 8px;
  height: 8px;
  border-radius: var(--ff-radius-pill);
  background: currentcolor;
}
.ui-status--open {
  background: var(--ff-success-soft);
  color: var(--ff-success);
}
.ui-status--closed {
  background: var(--ff-error-soft);
  color: var(--ff-error);
}
</style>

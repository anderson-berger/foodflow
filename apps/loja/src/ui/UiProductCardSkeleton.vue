<script setup lang="ts">
// Esqueleto do card de produto, com as mesmas medidas (spec 003, 6.4).
withDefaults(defineProps<{ layout?: 'row' | 'column' }>(), { layout: 'row' });
</script>

<template>
  <div class="ui-skeleton" :class="`ui-skeleton--${layout}`" aria-hidden="true">
    <span class="ui-skeleton__media"></span>
    <span class="ui-skeleton__body">
      <span class="ui-skeleton__line ui-skeleton__line--name"></span>
      <span class="ui-skeleton__line"></span>
      <span class="ui-skeleton__line ui-skeleton__line--short"></span>
    </span>
  </div>
</template>

<style scoped>
.ui-skeleton {
  display: flex;
  gap: var(--ff-space-3);
  padding: var(--ff-space-3);
  border-radius: var(--ff-radius-lg);
  background: var(--ff-surface);
  box-shadow: var(--ff-shadow-sm);
  animation: ui-skeleton-pulse 1.4s ease-in-out infinite;
}
.ui-skeleton--column {
  flex-direction: column;
}
.ui-skeleton__media {
  flex: none;
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface-sunken);
}
.ui-skeleton--row .ui-skeleton__media {
  width: 96px;
  height: 96px;
}
.ui-skeleton--column .ui-skeleton__media {
  width: 100%;
  aspect-ratio: 4 / 3;
}
.ui-skeleton__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--ff-space-2);
}
.ui-skeleton__line {
  height: 14px;
  border-radius: var(--ff-radius-xs);
  background: var(--ff-surface-sunken);
}
.ui-skeleton__line--name {
  width: 60%;
  height: 18px;
}
.ui-skeleton__line--short {
  width: 40%;
}
@keyframes ui-skeleton-pulse {
  50% {
    opacity: 0.55;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ui-skeleton {
    animation: none;
  }
}
</style>
